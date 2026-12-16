// Análise do tráfego pago de um cliente (Relatórios e Registrar manutenção):
// - números por campanha e por anúncio (com a miniatura do criativo), comparados com o período anterior;
// - selos simples (melhor custo, caro, cansando) e a meta de custo da conta (verde/vermelho);
// - "✨ Analisar com IA": monta o pedido de gestor de tráfego (`pedidoTrafego` em ia.js) e a resposta vira o registro;
// - "🔎 Ver anúncios do nicho": Biblioteca de Anúncios da Meta buscando pelo nicho e pelos concorrentes da conta.
import { el, avisar, fmtMoeda, fmtData, hojeISO, addDias, plural } from "../ui.js";
import { dados } from "../db.js";
import { metaDisponivel, metaConectada, conectarMeta, anunciosPor, resultadoPrincipal, comResultado, periodoAnterior, NOME_RESULTADO } from "../meta.js";
import { pedidoTrafego, camposDaAnalise } from "../ia.js";
import { abrirAssistenteIA } from "./assistenteIA.js";

const fmtNumero = (n) => Number(n || 0).toLocaleString("pt-BR");
const fmtPct = (n) => `${Number(n || 0).toFixed(2).replace(".", ",")}%`;

/** Contas Meta ativas do cliente. */
export const contasMeta = (clienteId) => dados.contasAds.filter((x) => x.clienteId === clienteId && x.plataforma === "Meta Ads" && x.ativo !== false);

/** Soma linhas (campanhas) em totais com custo, CTR e CPM. */
export function totaisDe(linhas) {
  const t = linhas.reduce((s, x) => { for (const k of ["investido", "impressoes", "cliques", "resultados"]) s[k] += x[k] || 0; return s; }, { investido: 0, impressoes: 0, cliques: 0, resultados: 0 });
  return { ...t, custo: t.resultados ? t.investido / t.resultados : null, ctr: t.impressoes ? (t.cliques / t.impressoes) * 100 : 0, cpm: t.impressoes ? (t.investido / t.impressoes) * 1000 : 0 };
}

/**
 * Busca campanhas e anúncios do período e do período anterior, de todas as contas Meta do cliente.
 * Retorna { tipo, nome: [singular, plural], de, ate, anterior, campanhas, anuncios, totais, totaisAnt, meta, contas }.
 */
export async function carregarAnalise(clienteId, de, ate) {
  const contas = contasMeta(clienteId);
  if (!contas.length) throw new Error("Cadastre a conta de anúncio da Meta do cliente em Tráfego pago.");
  const anterior = periodoAnterior(de, ate);
  const juntar = async (nivel, [d, a]) => (await Promise.all(contas.map((c) => anunciosPor(c.idConta, nivel, d, a)))).flat();
  const [camp, ads, campAnt, adsAnt] = await Promise.all([juntar("campaign", [de, ate]), juntar("ad", [de, ate]),
    juntar("campaign", anterior).catch(() => []), juntar("ad", anterior).catch(() => [])]);
  const tipo = resultadoPrincipal(camp, contas.find((c) => c.resultado && c.resultado !== "auto")?.resultado);
  const ligar = (atual, antes) => {
    const ant = new Map(comResultado(antes, tipo).map((x) => [x.id, x]));
    return comResultado(atual, tipo).filter((x) => x.investido > 0).map((x) => ({ ...x, anterior: ant.get(x.id) || null }))
      .sort((a, b) => b.resultados - a.resultados || (a.custo ?? 1e9) - (b.custo ?? 1e9) || b.investido - a.investido);
  };
  const campanhas = ligar(camp, campAnt);
  const anuncios = marcarSelos(ligar(ads, adsAnt));
  const meta = Number(contas.find((c) => Number(c.metaCusto) > 0)?.metaCusto) || null;
  return { tipo, nome: NOME_RESULTADO[tipo], de, ate, anterior, contas, campanhas, anuncios, meta,
    totais: totaisDe(comResultado(camp, tipo)), totaisAnt: totaisDe(comResultado(campAnt, tipo)) };
}

/** Selos dos criativos: 🏆 melhor custo, 💸 gastou sem resultado / caro, 😴 cansando (frequência alta e CTR caindo). */
function marcarSelos(ads) {
  const total = ads.reduce((s, x) => s + x.investido, 0);
  const relevante = (x) => x.investido >= Math.max(20, total * 0.05);
  const comCusto = ads.filter((x) => x.custo != null && relevante(x));
  const media = comCusto.length ? comCusto.reduce((s, x) => s + x.custo, 0) / comCusto.length : null;
  const melhor = comCusto.slice().sort((a, b) => a.custo - b.custo)[0];
  return ads.map((x) => {
    const selos = [];
    if (melhor && x === melhor && comCusto.length > 1) selos.push(["ok", "🏆 Melhor custo"]);
    if (relevante(x) && !x.resultados) selos.push(["alerta", "💸 Gastou sem resultado"]);
    else if (media && x.custo != null && relevante(x) && x.custo > media * 1.5) selos.push(["alerta", "💸 Caro"]);
    if (x.frequencia >= 4 || (x.frequencia >= 3 && x.anterior?.ctr && x.ctr < x.anterior.ctr * 0.8)) selos.push(["atencao", "😴 Cansando"]);
    return { ...x, selos };
  });
}

/** "↑ 12%" ao lado de um número; menorMelhor = custo (subir é ruim). */
function seta(atual, antes, menorMelhor = false) {
  if (!antes || atual == null) return null;
  const v = Math.round(((atual - antes) / antes) * 100);
  if (!v) return el("span", { class: "variacao" }, "=");
  const bom = menorMelhor ? v < 0 : v > 0;
  return el("span", { class: `variacao ${bom ? "sobe" : "desce"}`, title: "Comparado com o período anterior" }, `${v > 0 ? "↑" : "↓"} ${Math.abs(v)}%`);
}

/** Texto curto dos resultados (para a manutenção): "42 conversas · R$ 8,50 por conversa · CTR 1,90%". */
export const textoResultados = (t, [um, varios]) =>
  [`${fmtNumero(t.resultados)} ${t.resultados === 1 ? um : varios}`, t.custo != null ? `${fmtMoeda(t.custo)} por ${um}` : "", `CTR ${fmtPct(t.ctr)}`].filter(Boolean).join(" · ");

/** Fotografia compacta dos números (fica guardada no registro de manutenção). */
export const fotoDosNumeros = (a) => ({
  de: a.de, ate: a.ate, resultado: a.tipo, totais: a.totais,
  campanhas: a.campanhas.slice(0, 15).map(({ nome, investido, resultados, custo, ctr, frequencia }) => ({ nome, investido, resultados, custo, ctr, frequencia })),
  anuncios: a.anuncios.slice(0, 15).map(({ nome, campanha, investido, resultados, custo, ctr, frequencia, tipoMidia }) => ({ nome, campanha, investido, resultados, custo, ctr, frequencia, tipoMidia: tipoMidia || "" }))
});

/** Link da Biblioteca de Anúncios da Meta (anúncios no ar no Brasil) buscando um termo. */
export const linkBiblioteca = (termo) =>
  `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&media_type=all&search_type=keyword_unordered&q=${encodeURIComponent(termo)}`;

/** Termos para buscar referências: nicho e concorrentes das contas. */
export function termosDoNicho(contas) {
  const termos = [];
  for (const c of contas) {
    if (c.nicho) termos.push(["Nicho", c.nicho.trim()]);
    for (const x of String(c.concorrentes || "").split("\n").map((l) => l.trim()).filter(Boolean)) termos.push(["Concorrente", x.replace(/^@/, "")]);
  }
  return termos.filter(([, t], i, l) => t && l.findIndex(([, u]) => u === t) === i);
}

/** Abre a análise da IA; a resposta abre o registro de manutenção já com a análise e os testes. */
export function analisarComIA(cliente, a, abrirManutencao) {
  const manutencoes = dados.manutencoes.filter((m) => m.clienteId === cliente.id).sort((x, y) => y.data.localeCompare(x.data));
  abrirAssistenteIA({
    ctx: { clienteId: cliente.id }, titulo: "Analisar tráfego",
    explicacao: `O pedido leva os números de ${fmtData(a.de, true)} a ${fmtData(a.ate, true)} por campanha e por criativo, a comparação com o período anterior, o objetivo e a meta da conta e o histórico de ${plural(manutencoes.length, "manutenção", "manutenções")}. A IA analisa como um gestor de tráfego, pesquisa tendências do nicho e sugere testes.`,
    pedidoPronto: () => pedidoTrafego({ clienteId: cliente.id, de: a.de, ate: a.ate, anterior: a.anterior, tipo: a.tipo, nomeResultado: a.nome,
      contas: a.contas, totais: a.totais, totaisAnt: a.totaisAnt, campanhas: a.campanhas, anuncios: a.anuncios, manutencoes }),
    rotuloUsar: "Guardar no registro de manutenção",
    aoUsar: (r, bruto) => {
      const { analise, testes } = camposDaAnalise(r, bruto);
      abrirManutencao({ clienteId: cliente.id, data: hojeISO(), plataforma: "Meta Ads", analise, proximosPassos: testes,
        investimento: Math.round(a.totais.investido * 100) / 100, resultados: textoResultados(a.totais, a.nome), numeros: fotoDosNumeros(a) });
    }
  });
}

/**
 * Seção "Campanhas e criativos" dos Relatórios. Carrega depois; sem conexão, mostra o botão de conectar.
 * abrirManutencao: de views/trafego.js (passado para não criar import circular).
 */
export function blocoAnalise(cliente, de, ate, renderizar, abrirManutencao) {
  const contas = contasMeta(cliente.id);
  if (!contas.length || !metaDisponivel()) return null;
  const secao = el("section", { class: "bloco analise-trafego" });
  const titulo = el("h2", {}, `Campanhas e criativos · ${cliente.nome}`);
  if (!metaConectada()) {
    secao.append(titulo, el("p", { class: "subtitulo" }, "Conecte o Facebook para ver os números por campanha e por criativo."),
      el("button", { class: "secundario mini", onClick: async (e) => { e.currentTarget.disabled = true; try { await conectarMeta(); renderizar?.(); } catch (erro) { avisar(erro.message, "erro"); e.currentTarget.disabled = false; } } }, "Conectar Facebook"));
    return secao;
  }
  const termos = termosDoNicho(contas);
  const nicho = el("details", { class: "menu-nicho" },
    el("summary", { class: "botao-link secundario", title: "Anúncios no ar agora, na Biblioteca de Anúncios da Meta" }, "🔎 Ver anúncios do nicho"),
    el("div", { class: "menu-nicho-lista" },
      termos.length ? termos.map(([tipo, t]) => el("a", { href: linkBiblioteca(t), target: "_blank", rel: "noopener" }, `${tipo}: ${t} ↗`))
        : el("p", { class: "subtitulo" }, "Cadastre o nicho e os concorrentes na conta de anúncio (Tráfego pago) para buscar com um clique."),
      el("a", { href: linkBiblioteca(cliente.nome), target: "_blank", rel: "noopener" }, `Anúncios de ${cliente.nome} ↗`)));
  const botaoIA = el("button", { class: "destaque", disabled: true }, "✨ Analisar com IA");
  const botaoRegistro = el("button", { class: "secundario", onClick: () => abrirManutencao({ clienteId: cliente.id, data: hojeISO(), plataforma: "Meta Ads" }) }, "Registrar manutenção");
  const corpo = el("div", {}, el("p", { class: "subtitulo" }, "Carregando campanhas e criativos da Meta…"));
  secao.append(el("div", { class: "com-acao" }, titulo, el("div", { class: "acoes-esquerda" }, botaoIA, nicho, botaoRegistro)), corpo);

  carregarAnalise(cliente.id, de, ate).then((a) => {
    botaoIA.disabled = false;
    botaoIA.onclick = () => analisarComIA(cliente, a, abrirManutencao);
    const [um, varios] = a.nome;
    const t = a.totais, ant = a.totaisAnt;
    const naMeta = a.meta && t.custo != null ? t.custo <= a.meta : null;
    const kpi = (rotulo, valor, variacao, classe = "") => el("div", { class: `numero-anuncio ${classe}` }, el("strong", {}, valor, " ", variacao), el("span", {}, rotulo));
    const linhaTabela = (x) => el("tr", {},
      el("td", {}, x.nome),
      el("td", {}, fmtMoeda(x.investido), " ", seta(x.investido, x.anterior?.investido)),
      el("td", {}, fmtNumero(x.resultados), " ", seta(x.resultados, x.anterior?.resultados)),
      el("td", { class: a.meta && x.custo != null ? (x.custo <= a.meta ? "ok" : "alerta") : "" }, x.custo == null ? "—" : fmtMoeda(x.custo), " ", seta(x.custo, x.anterior?.custo, true)),
      el("td", {}, fmtPct(x.ctr)), el("td", {}, Number(x.frequencia || 0).toFixed(1).replace(".", ",")));
    const cabecalhoTabela = el("thead", {}, el("tr", {}, ["Nome", "Investido", varios[0].toUpperCase() + varios.slice(1), `Custo por ${um}`, "CTR", "Frequência"].map((h) => el("th", {}, h))));
    const mostrarTodos = { v: false };
    const grade = el("div", { class: "grade-criativos" });
    const desenharGrade = () => grade.replaceChildren(...(mostrarTodos.v ? a.anuncios : a.anuncios.slice(0, 8)).map((x) => el("article", { class: "cartao-criativo" },
      // A miniatura da Meta expira: se não carregar, mostra o tipo do criativo
      x.miniatura ? el("img", { src: x.miniatura, alt: `Criativo ${x.nome}`, loading: "lazy", referrerpolicy: "no-referrer",
        onError: (e) => e.currentTarget.replaceWith(el("div", { class: "sem-miniatura" }, x.tipoMidia || "Criativo")) }) : el("div", { class: "sem-miniatura" }, x.tipoMidia || "Criativo"),
      el("div", { class: "criativo-info" },
        el("strong", { title: x.nome }, x.nome),
        el("span", { class: "subtitulo" }, [x.tipoMidia, x.campanha].filter(Boolean).join(" · ")),
        x.selos.length ? el("div", { class: "selos-criativo" }, x.selos.map(([c, r]) => el("span", { class: `etiqueta selo-${c}` }, r))) : null,
        el("div", { class: "criativo-numeros" },
          el("span", {}, el("b", {}, fmtNumero(x.resultados)), ` ${x.resultados === 1 ? um : varios} `, seta(x.resultados, x.anterior?.resultados)),
          el("span", { class: a.meta && x.custo != null ? (x.custo <= a.meta ? "ok" : "alerta") : "" }, el("b", {}, x.custo == null ? "—" : fmtMoeda(x.custo)), ` por ${um}`),
          el("span", {}, `${fmtMoeda(x.investido)} · CTR ${fmtPct(x.ctr)}`))))));
    desenharGrade();
    corpo.replaceChildren(...[
      el("p", { class: "subtitulo" }, `Resultado: ${varios}. Comparado com ${fmtData(a.anterior[0], true)} a ${fmtData(a.anterior[1], true)}.${a.meta ? ` Meta: até ${fmtMoeda(a.meta)} por ${um}.` : " Defina a meta de custo na conta de anúncio para ver verde/vermelho."}`),
      el("div", { class: "numeros-anuncios" },
        kpi("Investido", fmtMoeda(t.investido), seta(t.investido, ant.investido)),
        kpi(varios[0].toUpperCase() + varios.slice(1), fmtNumero(t.resultados), seta(t.resultados, ant.resultados)),
        kpi(`Custo por ${um}`, t.custo == null ? "—" : fmtMoeda(t.custo), seta(t.custo, ant.custo, true), naMeta == null ? "" : naMeta ? "ok" : "alerta"),
        kpi("CTR", fmtPct(t.ctr), seta(t.ctr, ant.ctr)),
        kpi("CPM", fmtMoeda(t.cpm), seta(t.cpm, ant.cpm, true))),
      el("h3", {}, "Campanhas"),
      a.campanhas.length ? el("div", { class: "tabela-rolavel" }, el("table", { class: "tabela-relatorio tabela-campanhas" }, cabecalhoTabela, el("tbody", {}, a.campanhas.map(linhaTabela))))
        : el("p", { class: "subtitulo" }, "Nenhuma campanha com investimento no período."),
      el("h3", {}, `Criativos (${a.anuncios.length})`),
      a.anuncios.length ? grade : el("p", { class: "subtitulo" }, "Nenhum anúncio com investimento no período."),
      a.anuncios.length > 8 ? el("button", { class: "link", onClick: (e) => { mostrarTodos.v = !mostrarTodos.v; e.currentTarget.textContent = mostrarTodos.v ? "Mostrar só os 8 melhores" : `Ver todos os ${a.anuncios.length}`; desenharGrade(); } }, `Ver todos os ${a.anuncios.length}`) : null].filter(Boolean));
  }).catch((e) => corpo.replaceChildren(el("p", { class: "subtitulo" }, `Não consegui ler as campanhas: ${e.message}`)));
  return secao;
}

/**
 * Números para o registro de manutenção: desde a última manutenção (ou 7 dias) até hoje.
 * Retorna { de, ate, investimento, resultados, numeros } ou null sem conta/conexão.
 */
export async function numerosParaManutencao(clienteId) {
  if (!contasMeta(clienteId).length || !metaDisponivel() || !metaConectada()) return null;
  const ultima = dados.manutencoes.filter((m) => m.clienteId === clienteId).map((m) => m.data).sort().pop();
  const hoje = hojeISO();
  const de = ultima && ultima < hoje ? addDias(ultima, 1) : addDias(hoje, -7);
  const a = await carregarAnalise(clienteId, de, hoje);
  return { de, ate: hoje, investimento: Math.round(a.totais.investido * 100) / 100, resultados: textoResultados(a.totais, a.nome), numeros: fotoDosNumeros(a) };
}
