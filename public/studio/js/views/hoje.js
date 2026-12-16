// Tela inicial: o que está atrasado, o que vence hoje, a semana e os conteúdos próximos.
import { abrirLoteAprovacao } from "./loteAprovacao.js";
import { el, hojeISO, addDias, fmtData, fmtDiaSemana, fmtMoeda, vazio, plural, abrirModal } from "../ui.js";
import { dados, nomeCliente, marcasDo } from "../db.js";
import { cartaoTarefa, atrasada, abrirTarefa, cabecalho, seloCliente, abas } from "./componentes.js";
import { emailAtivo } from "../emails.js";
import { agendaConectada } from "../agenda.js";
import { rotuloStatusConteudo, TIPO_CONTEUDO } from "../constantes.js";
import { dataPost } from "../exportacao.js";
import { dentroDaProducao } from "../producao.js";
import { pode, tarefaVisivel, eu, ehAdmin } from "../permissoes.js";
import { compromissosEntre } from "../agenda.js";
import { abrirCompromisso, cartaoCompromisso, meuCompromisso } from "../compromissos.js";
import { menuSuspenso, novoPost } from "./calendario.js";
import { contarPendencias, resumoPendencias, abrirPendencias } from "../pendencias.js";

const lerPreferencia = () => { try { return localStorage.getItem("hyper-hoje-visao"); } catch { return null; } };
const guardar = (chave, valor) => { try { localStorage.setItem(chave, valor); } catch {} };
/** Dias fechados em "Próximos 7 dias" (só datas de hoje em diante, para a lista não crescer). */
function lerRecolhidos() {
  try { return (JSON.parse(localStorage.getItem("hyper-dias-recolhidos") || "[]") || []).filter((d) => d >= hojeISO()); } catch { return []; }
}
function guardarRecolhido(dia, fechado) {
  const atuais = lerRecolhidos().filter((d) => d !== dia);
  guardar("hyper-dias-recolhidos", JSON.stringify(fechado ? [...atuais, dia] : atuais));
}

const celular = () => matchMedia("(max-width: 760px)").matches;
/**
 * Parte do Hoje que abre e fecha. No celular começa fechada (o dia vem primeiro, sem rolar por tudo); no computador, aberta.
 * A escolha de cada pessoa fica neste navegador.
 */
function parte(id, titulo, conteudo, { classe = "", acao = null } = {}) {
  let escolhas = {};
  try { escolhas = JSON.parse(localStorage.getItem("hyper-hoje-partes") || "{}") || {}; } catch {}
  const caixa = el("details", { id: `hoje-${id}`, class: `parte-hoje ${classe}`, open: escolhas[id] ?? !celular() },
    el("summary", {}, el("h2", {}, titulo)), acao, conteudo);
  // No clique (e não no "toggle", que chega depois): a escolha vale mesmo se a tela for refeita ou recarregada em seguida
  caixa.querySelector("summary").addEventListener("click", () => {
    const aberta = !caixa.open;
    let atuais = {};
    try { atuais = JSON.parse(localStorage.getItem("hyper-hoje-partes") || "{}") || {}; } catch {}
    guardar("hyper-hoje-partes", JSON.stringify({ ...atuais, [id]: aberta }));
  });
  return caixa;
}

/** Rola até uma parte do Hoje (abre, se estiver fechada) e leva o foco do teclado junto. */
function irPara(id) {
  const alvo = document.getElementById(`hoje-${id}`);
  if (!alvo) return;
  const titulo = alvo.matches("details") ? alvo.querySelector("summary") : alvo;
  if (alvo.matches("details") && !alvo.open) titulo.click(); // pelo clique, a escolha fica guardada
  alvo.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  titulo.focus({ preventScroll: true });
}

/** Lista de primeiros passos do administrador (some quando tudo estiver pronto ou ao dispensar). */
function primeirosPassos(renderizar) {
  if (!ehAdmin()) return null;
  try { if (localStorage.getItem("hyper-primeiros-passos") === "ok") return null; } catch {}
  // Identidade: em grupos conta cada marca; nos clientes de uma marca só, o próprio cliente
  const ativos = dados.clientes.filter((c) => c.ativo !== false);
  const unidades = ativos.flatMap((c) => (marcasDo(c.id).length ? marcasDo(c.id) : [c]));
  const comMarca = unidades.filter((u) => u.tomDeVoz && (u.paleta || []).length).length;
  const passos = [
    ["Ligar os e-mails automáticos (convites, avisos, resumo diário)", emailAtivo(), "#/config"],
    ["Google Agenda automática funcionando (Ajustes → Testar agenda)", agendaConectada(), "#/config"],
    [`Preencher a identidade das marcas: tom de voz e cores (${comMarca} de ${unidades.length})`, unidades.length > 0 && comMarca >= unidades.length, "#/clientes"],
    ["Convidar a equipe", dados.membros.length > 1, "#/usuarios"],
    ["Criar as rotinas (produção, planejamento, cobrança)", dados.recorrencias.length > 0, "#/rotinas"],
    ["Ligar os relatórios do Instagram e Facebook", !!(dados.config.find((c) => c.id === "meta")?.appId), "#/config"]
  ];
  const feitos = passos.filter(([, ok]) => ok).length;
  if (feitos === passos.length) return null;
  return parte("passos", `Primeiros passos (${feitos}/${passos.length})`, [
    el("button", { class: "link", onClick: () => { guardar("hyper-primeiros-passos", "ok"); renderizar(); } }, "Dispensar"),
    el("div", { class: "barra-progresso" }, el("span", { style: { width: `${Math.round((feitos / passos.length) * 100)}%` } })),
    el("ul", { class: "lista-passos" }, passos.map(([texto, ok, link]) => el("li", { class: ok ? "feito" : "" },
      el("span", { class: "check-passo", "aria-hidden": "true" }, ok ? "✓" : ""), ok ? texto : el("a", { href: link }, texto))))], { classe: "bloco primeiros-passos" });
}

/** Dicas rápidas para quem está começando (uma vez por navegador). */
function dicas(renderizar) {
  try { if (localStorage.getItem("hyper-dicas") === "ok") return null; } catch {}
  const item = (titulo, texto) => el("li", {}, el("strong", {}, titulo), " ", texto);
  return parte("dicas", "Dicas rápidas", [el("button", { class: "link", onClick: () => { guardar("hyper-dicas", "ok"); renderizar(); } }, "Entendi"),
    el("ul", {},
      item("Ctrl+K", "(⌘K no Mac) busca qualquer cliente, post, tarefa ou tela."),
      item("Clique no seu nome", "(embaixo, no menu) para pôr foto, escolher o e-mail da sua agenda e pedir mais acesso."),
      item("Minhas × Equipe:", "aqui no Hoje você vê primeiro o que é seu."),
      item("No celular,", "use \"Adicionar à tela de início\" no navegador para ter o Hyper Studio como um aplicativo."))], { classe: "bloco dicas" });
}

export function render({ estado = {}, renderizar = () => {} } = {}) {
  const hoje = hojeISO();
  const fimSemana = addDias(hoje, 7);
  const todasVisiveis = dados.tarefas.filter(tarefaVisivel);
  const minha = (t) => t.responsavel && t.responsavel === eu.nome;
  // Começa em "Minhas" quando a pessoa tem tarefas abertas em seu nome
  estado.visao ??= lerPreferencia() || (todasVisiveis.some((t) => minha(t) && t.status !== "concluido") ? "minhas" : "equipe");
  const soMinhas = estado.visao === "minhas";
  const visiveis = soMinhas ? todasVisiveis.filter(minha) : todasVisiveis;
  // Posts que estão dentro de um "Produzir semana" não aparecem soltos: ficam na checklist dessa tarefa
  const abertas = visiveis.filter((t) => t.status !== "concluido" && !dentroDaProducao(t));
  const atrasadas = abertas.filter(atrasada).sort((a, b) => a.prazo.localeCompare(b.prazo));
  const deHoje = abertas.filter((t) => t.prazo === hoje);
  const semana = abertas.filter((t) => t.prazo > hoje && t.prazo <= fimSemana).sort((a, b) => a.prazo.localeCompare(b.prazo));
  const semPrazo = abertas.filter((t) => !t.prazo);
  const feitasHoje = visiveis.filter((t) => t.status === "concluido" && t.concluidoEm === hoje && !dentroDaProducao(t));

  const conteudos = (pode("conteudo") ? visiveis : [])
    .filter((c) => c.tipo === TIPO_CONTEUDO && dataPost(c) >= hoje && dataPost(c) <= fimSemana && c.statusConteudo !== "publicado")
    .sort((a, b) => (dataPost(a) + (a.hora || "")).localeCompare(dataPost(b) + (b.hora || "")));

  const compromissos = compromissosEntre(hoje, fimSemana)
    .filter(({ c }) => !soMinhas || meuCompromisso(c));
  const mes = hoje.slice(0, 7);
  const aReceber = dados.financeiro.filter((f) => f.tipo === "receita" && f.status !== "pago" && f.vencimento?.startsWith(mes));
  const vencidas = dados.financeiro.filter((f) => f.tipo === "receita" && f.status !== "pago" && f.vencimento && f.vencimento < hoje);

  const saudacao = new Date().getHours() < 12 ? "Bom dia" : new Date().getHours() < 18 ? "Boa tarde" : "Boa noite";
  const dataExtenso = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  // Próximos dias: cada dia abre e fecha (o que você fechou fica fechado neste navegador)
  const recolhidos = lerRecolhidos();
  const grupoPorDia = (lista) => {
    const dias = {};
    lista.forEach((t) => (dias[t.prazo] ??= []).push(t));
    return Object.entries(dias).map(([d, ts]) => {
      const caixa = el("details", { class: "grupo-dia", open: !recolhidos.includes(d) },
        el("summary", {}, el("h3", {}, `${fmtDiaSemana(d)} · ${fmtData(d, true)}`, el("span", { class: "contador" }, ts.length))),
        ts.map((t) => cartaoTarefa(t)));
      caixa.addEventListener("toggle", () => guardarRecolhido(d, !caixa.open));
      return caixa;
    });
  };
  const alternarTodos = (abrir) => { guardar("hyper-dias-recolhidos", JSON.stringify(abrir ? [] : [...new Set(semana.map((t) => t.prazo))])); renderizar(); };

  return el("div", { class: "tela" },
    cabecalho(`${saudacao}${eu.nome ? `, ${eu.nome.split(" ")[0]}` : ""}!`, dataExtenso.charAt(0).toUpperCase() + dataExtenso.slice(1),
      abas([["minhas", "Minhas"], ["equipe", "Equipe"]], estado.visao, (v) => { estado.visao = v; guardar("hyper-hoje-visao", v); renderizar(); }),
      menuSuspenso("+ Novo", [
        pode("conteudo") ? ["▣ Post", () => novoPost({ data: hoje })] : null,
        ["✓ Tarefa", () => abrirTarefa({ prazo: hoje, responsavel: eu.nome })],
        ["◷ Compromisso", () => abrirCompromisso({ data: hoje })],
        pode("conteudo") ? ["🔗 Material para aprovação", () => abrirLoteAprovacao()] : null
      ], "destaque")),
    celular() ? null : [primeirosPassos(renderizar), dicas(renderizar)],

    // Atrasadas · Hoje (para hoje | concluídas) · Próximos 7 dias · Pendências (abre o que espera por você)
    el("div", { class: "resumo" },
      // Tocar no número leva à lista; zerado, é só informação
      cartaoNumero("Atrasadas", atrasadas.length, atrasadas.length ? "numero alerta" : "numero", () => { estado.todasAtrasadas = true; renderizar(); irPara("atrasadas"); }),
      el("div", { class: "numero numero-duplo" },
        cartaoNumero("Para hoje", deHoje.length + compromissos.filter((x) => x.data === hoje).length, "", () => irPara(deHoje.length ? "hoje" : "compromissos")),
        cartaoNumero("Feitas hoje", feitasHoje.length, "ok", () => {
          const fechar = abrirModal("Feitas hoje", el("div", { onClick: (e) => { if (e.target.closest(".cartao-tarefa")) fechar(); } }, feitasHoje.map((t) => cartaoTarefa(t))));
        })),
      cartaoNumero("Próximos 7 dias", semana.length, "numero", () => irPara("semana")),
      (() => {
        const n = contarPendencias();
        return el("button", { type: "button", class: `numero numero-pendencias ${n ? "com-pendencias" : ""}`, title: resumoPendencias() || "Nenhuma pendência",
          onClick: () => abrirPendencias(abrirTarefa, renderizar) },
          el("strong", {}, n), el("span", {}, "Pendências"), n ? el("small", {}, resumoPendencias()) : el("small", {}, "tudo em dia"));
      })()),

    vencidas.length ? el("a", { class: "faixa-alerta", href: "#/financeiro" },
      `💰 ${plural(vencidas.length, "recebimento vencido", "recebimentos vencidos")}: ${fmtMoeda(vencidas.reduce((s, f) => s + (f.valor || 0), 0))}. Ver financeiro →`) : null,

    el("div", { class: "colunas-hoje" },
      el("section", { class: "bloco" },
        atrasadas.length ? [el("h2", { id: "hoje-atrasadas", class: "titulo-alerta", tabindex: "-1" }, `Atrasadas (${atrasadas.length})`), listaCurta(atrasadas, estado, renderizar)] : null,
        el("h2", { id: "hoje-hoje", tabindex: "-1" }, `Hoje (${deHoje.length})`),
        deHoje.length ? deHoje.map((t) => cartaoTarefa(t)) : vazio(soMinhas ? "Nada seu vencendo hoje. 🎉" : "Nada vencendo hoje. 🎉"),
        parte("semana", `Próximos 7 dias (${semana.length})`, semana.length ? [el("div", { class: "acoes-dias" },
          el("button", { class: "link", onClick: () => alternarTodos(true) }, "Abrir todos"),
          el("button", { class: "link", onClick: () => alternarTodos(false) }, "Fechar todos")), ...grupoPorDia(semana)] : vazio("Semana livre por enquanto.")),
        semPrazo.length ? parte("semprazo", `Sem prazo (${semPrazo.length})`, semPrazo.map((t) => cartaoTarefa(t))) : null),

      el("aside", { class: "bloco lateral" },
        el("div", { class: "com-acao" }, el("h2", { id: "hoje-compromissos", tabindex: "-1" }, "Compromissos"),
          el("button", { class: "secundario mini", onClick: () => abrirCompromisso({ data: hoje }) }, "+ Compromisso")),
        compromissos.length ? compromissos.map(({ c, data }) => el("div", {},
          data !== hoje ? el("div", { class: "dia-compromisso" }, `${fmtDiaSemana(data)} · ${fmtData(data, true)}`) : el("div", { class: "dia-compromisso hoje" }, "Hoje"),
          cartaoCompromisso(c))) : vazio("Nenhum compromisso nos próximos 7 dias."),

        !pode("conteudo") ? null : parte("conteudos", `Conteúdos da semana (${conteudos.length})`, conteudos.length ? conteudos.map((c) =>
          el("a", { class: "item-conteudo", href: "#/calendario" },
            el("span", { class: "data-mini" }, fmtData(dataPost(c), true)),
            el("div", {},
              el("strong", {}, c.titulo),
              el("div", { class: "cartao-meta" }, seloCliente(c.clienteId), el("span", { class: "etiqueta" }, c.formato),
                el("span", { class: `etiqueta st-${c.statusConteudo || "ideia"}` }, rotuloStatusConteudo(c.statusConteudo || "ideia"))))))
          : vazio("Nenhum conteúdo programado.", el("a", { href: "#/calendario", class: "link" }, "Abrir calendário →"))),

        !pode("financeiro") ? null : parte("receber", "A receber este mês", aReceber.length ? [
          el("p", { class: "numero-grande" }, fmtMoeda(aReceber.reduce((s, f) => s + (f.valor || 0), 0))),
          aReceber.slice(0, 6).map((f) => el("div", { class: "linha-fin" },
            el("span", {}, f.clienteId ? nomeCliente(f.clienteId) : f.descricao),
            el("span", {}, `${fmtData(f.vencimento, true)} · ${fmtMoeda(f.valor)}`)))
        ] : vazio("Nada pendente este mês.", el("a", { href: "#/financeiro", class: "link" }, "Abrir financeiro →"))))),
    celular() ? [primeirosPassos(renderizar), dicas(renderizar)] : null);
}

/** Muitas atrasadas não empurram o dia para baixo: mostra as 5 mais antigas e o resto num toque. */
function listaCurta(lista, estado, renderizar, n = 5) {
  if (lista.length <= n + 1 || estado.todasAtrasadas) return lista.map((t) => cartaoTarefa(t));
  return [...lista.slice(0, n).map((t) => cartaoTarefa(t)),
    el("button", { class: "secundario ver-todas", onClick: () => { estado.todasAtrasadas = true; renderizar(); } }, `Ver todas as ${lista.length} atrasadas`)];
}

function cartaoNumero(rotulo, n, classe, aoTocar) {
  const dentro = [el("strong", {}, n), el("span", {}, rotulo)];
  return n ? el("button", { type: "button", class: `${classe} numero-link`, title: `Ver: ${rotulo.toLowerCase()}`, onClick: aoTocar }, dentro) : el("div", { class: classe }, dentro);
}
