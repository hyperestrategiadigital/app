// Site (só administradores): edita a landing page da raiz do domínio, com prévia ao vivo.
// Banco (espacos/hyper/site): `rascunho` (salvo sozinho), `publicado` (o que o visitante lê, sem nada interno),
// `historico` (últimas versões completas; a primeira é a que está no ar), `imagens` (ids enviados) e `img-...` (uma imagem cada).
// O conteúdo padrão e o HTML vêm de public/landing (conteudo.js e montar.js), os mesmos arquivos que a página usa.
import { el, avisar, confirmar, abrirModal, fmtData, hojeISO, diasAte, plural } from "../ui.js";
import { dados, lerSub, salvarSub, excluirSub, marcasDo } from "../db.js";
import { eu } from "../permissoes.js";
import { lerComoDataURL, carregarImagem } from "../arquivos.js";
import { cabecalho } from "./componentes.js";
import { PADRAO, IMAGENS, completar, campanhaValendo } from "../../../landing/conteudo.js";
import { numeroWhatsapp, lerPreco } from "../../../landing/montar.js";

const COL = ["site"];
const MAX_VERSOES = 6;
const LIMITE_IMAGEM = 350 * 1024; // leve para o visitante no celular
const CORES = [["claro", "Claro"], ["amarelo", "Amarelo"], ["roxo", "Roxo"], ["preto", "Preto"]];
const POSICOES = [["solta", "Solta, no meio"], ["direita", "Encostada na direita"], ["esquerda", "Encostada na esquerda"], ["foto", "Foto com cantos arredondados"]];

let conteudo = null; // rascunho em edição
let publicado = ""; // texto do que está no ar ("" = nunca publicou)
let publicadoEm = 0;
let versoes = [];
let idsImagens = [];
const imagens = new Map(); // id → data URL
let aba = "editar", aparelho = "celular", abertos = new Set(["campanha", "produtos"]);
let tela = null; // elementos da tela aberta: { blocos, quadro, situacao, faltas, ... }

/* ---------------- Leitura e gravação ---------------- */
async function carregar() {
  const [r, p, h, i] = await Promise.all(["rascunho", "publicado", "historico", "imagens"].map((id) => lerSub(COL, id)));
  publicado = p?.conteudo || "";
  publicadoEm = p?.publicadoEm || 0;
  versoes = h?.versoes || [];
  idsImagens = i?.ids || [];
  conteudo = completar(r?.conteudo ? JSON.parse(r.conteudo) : null);
}

/** O que vai para o ar: sem serviços ocultos nem preços que a página não mostraria (o documento é público). */
function paraPublicar(c) {
  const copia = structuredClone(c);
  if (copia.clientes.visivel === false) copia.clientes.itens = [];
  copia.produtos = copia.produtos.filter((p) => p.visivel !== false).map((p) => ({ ...p,
    preco: p.mostrarPreco === "sempre" || (p.mostrarPreco !== "nunca" && c.campanha.ativa) ? p.preco : "" }));
  return JSON.stringify(copia);
}
const mudou = () => paraPublicar(conteudo) !== publicado;

let espera = null, gravando = Promise.resolve(), salvoEm = "";
function salvarRascunho() {
  clearTimeout(espera); espera = null;
  const texto = JSON.stringify(conteudo);
  gravando = gravando.then(() => salvarSub(COL, { conteudo: texto, por: eu.email }, "rascunho"))
    .then(() => { salvoEm = new Date().toTimeString().slice(0, 5); situacao(); })
    .catch((e) => { salvoEm = ""; situacao("Não salvou"); avisar("O rascunho não foi salvo: " + e.message, "erro"); });
  return gravando;
}
/** Toda edição passa por aqui: atualiza a prévia na hora e salva o rascunho logo depois. */
function editou() {
  situacao("Salvando…");
  conferir();
  mandarPrevia();
  clearTimeout(espera);
  espera = setTimeout(salvarRascunho, 900);
}
window.addEventListener("pagehide", () => { if (espera) salvarRascunho(); });

const imagensUsadas = (c) => [...c.produtos, ...(c.clientes?.itens || []), c.sobre?.pessoa || {}].map((p) => p.imagem).filter((i) => /^img-/.test(i || ""));

async function publicar() {
  const problemas = faltas().filter((f) => f.grave);
  const ok = await confirmar(problemas.length
    ? `Ainda falta: ${problemas.map((f) => f.texto.toLowerCase().replace(/\.$/, "")).join("; ")}. Publicar assim mesmo?`
    : "Publicar estas mudanças no site? Quem abrir a página já vê a versão nova.");
  if (!ok) return;
  tela.publicar.disabled = true;
  try {
    await salvarRascunho();
    const texto = paraPublicar(conteudo), em = Date.now();
    await salvarSub(COL, { conteudo: texto, publicadoEm: em }, "publicado"); // público: sem nome de quem publicou
    versoes = [{ em, por: eu.nome || eu.email, conteudo: JSON.stringify(conteudo) }, ...versoes].slice(0, MAX_VERSOES);
    publicado = texto; publicadoEm = em;
    await salvarSub(COL, { versoes }, "historico");
    limparImagens().catch((e) => console.warn("Imagens sem uso:", e.message));
    avisar("Site publicado.", "ok", { acao: { rotulo: "Ver o site", fn: () => window.open("/", "_blank") } });
  } catch (e) { avisar("Não consegui publicar: " + e.message, "erro"); }
  tela.publicar.disabled = false;
  situacao();
}

/** Apaga imagens que não estão no rascunho nem em nenhuma versão guardada. */
async function limparImagens() {
  const usadas = new Set([...imagensUsadas(conteudo), ...versoes.flatMap((v) => imagensUsadas(JSON.parse(v.conteudo)))]);
  const sobras = idsImagens.filter((id) => !usadas.has(id));
  if (!sobras.length) return;
  for (const id of sobras) await excluirSub(COL, id);
  idsImagens = idsImagens.filter((id) => usadas.has(id));
  await salvarSub(COL, { ids: idsImagens }, "imagens");
}

function trocarConteudo(novo, msg) {
  const antes = conteudo;
  conteudo = completar(novo);
  desenharBlocos(); editou();
  avisar(msg, "ok", { desfazer: async () => { conteudo = antes; desenharBlocos(); editou(); } });
}
async function descartar() {
  if (!(await confirmar(versoes[0] ? "Descartar o rascunho e voltar para o que está no ar?" : "Descartar o rascunho e voltar para o texto original?"))) return;
  trocarConteudo(versoes[0] ? JSON.parse(versoes[0].conteudo) : null, "Rascunho descartado.");
}
function historico() {
  const fechar = abrirModal("Versões publicadas", versoes.length ? el("div", { class: "lista" }, versoes.map((v, i) => {
    const d = new Date(v.em);
    return el("div", { class: "linha-tabela" },
      el("strong", {}, `${fmtData(hojeISO(d))} às ${d.toTimeString().slice(0, 5)}`), el("span", { class: "subtitulo" }, v.por),
      el("span", { class: "espaco" }), i === 0 ? el("span", { class: "etiqueta ok" }, "No ar") : null,
      el("button", { class: "mini secundario", onClick: () => { fechar(); trocarConteudo(JSON.parse(v.conteudo), "Versão trazida para o rascunho. Confira e publique."); } }, "Usar esta"));
  })) : el("p", {}, "Cada vez que você publicar, a versão fica guardada aqui para poder voltar."));
}

/* ---------------- Prévia ---------------- */
let esperaPrevia = null, destino = ""; // destino: trecho para a prévia rolar no próximo envio
function mandarPrevia(irPara) {
  if (irPara) destino = irPara;
  clearTimeout(esperaPrevia);
  esperaPrevia = setTimeout(async () => {
    const quadro = tela?.quadro;
    if (!quadro?.contentWindow) return;
    await Promise.all(imagensUsadas(conteudo).map(buscarImagem));
    quadro.contentWindow.postMessage({ conteudo, imagens: Object.fromEntries(imagens), irPara: destino }, location.origin);
    destino = "";
  }, 120);
}
async function buscarImagem(id) {
  if (imagens.has(id)) return imagens.get(id);
  const dados = (await lerSub(COL, id).catch(() => null))?.dados || "";
  if (dados) imagens.set(id, dados);
  return dados;
}
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || !tela?.quadro || e.source !== tela.quadro.contentWindow) return;
  if (e.data?.previaPronta) mandarPrevia();
  if (e.data?.edita) abrirTrecho(e.data.edita);
});
/** Tocou num trecho da prévia: abre o campo dele no editor. */
function abrirTrecho(chave) {
  const [bloco, id] = chave.split(":");
  abertos.add(id ? "produtos" : bloco);
  if (id) abertos.add(chave);
  mudarAba("editar");
  desenharBlocos();
  const alvo = tela.blocos.querySelector(`[data-bloco="${CSS.escape(chave)}"]`);
  alvo?.scrollIntoView({ block: "start", behavior: "smooth" });
  alvo?.classList.add("site-achado");
  setTimeout(() => alvo?.classList.remove("site-achado"), 1600);
}
let rolagemEditor = 0;
function mudarAba(nova) {
  const pagina = document.scrollingElement, trocou = aba !== nova;
  if (trocou && nova === "previa") rolagemEditor = pagina.scrollTop;
  aba = nova;
  tela.raiz.dataset.aba = aba;
  tela.abas.querySelectorAll("button").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === aba));
  ajustarQuadro();
  // No celular a barra fica presa no topo: leva a prévia para logo abaixo dela
  if (trocou && nova === "previa") pagina.scrollTop += tela.colunas.getBoundingClientRect().top - tela.barra.offsetHeight - (parseFloat(getComputedStyle(tela.barra).top) || 0);
  if (trocou && nova === "editar") pagina.scrollTop = rolagemEditor;
}
/** O quadro tem a largura real do aparelho e é reduzido para caber na tela. */
function ajustarQuadro() {
  if (!tela) return;
  const caixa = tela.moldura.clientWidth, altura = tela.moldura.clientHeight;
  if (!caixa) return;
  const largura = aparelho === "celular" ? Math.min(430, Math.max(375, caixa)) : 1280;
  const escala = Math.min(1, caixa / largura);
  Object.assign(tela.quadro.style, { width: `${largura}px`, height: `${altura / escala}px`, transform: `scale(${escala})` });
}

/* ---------------- O que falta antes de publicar ---------------- */
function faltas() {
  const c = conteudo, lista = [], visiveis = c.produtos.filter((p) => p.visivel !== false);
  if (!numeroWhatsapp(c.contato.whatsapp)) lista.push({ texto: c.contato.whatsapp ? "O número do WhatsApp está incompleto." : "Número do WhatsApp.", detalhe: "Sem ele, os botões abrem a conversa, mas sem a mensagem pronta de cada serviço.", onde: "contato", grave: !!c.contato.whatsapp });
  if (c.campanha.ativa && c.campanha.ate && !campanhaValendo(c)) lista.push({ texto: "A campanha já terminou.", detalhe: "Os preços e o selo não aparecem mais. Mude a data ou desligue.", onde: "campanha" });
  const semPreco = visiveis.filter((p) => (p.mostrarPreco === "sempre" || (p.mostrarPreco === "campanha" && c.campanha.ativa)) && !lerPreco(p.preco));
  if (!c.privacidade.responsavel.trim()) lista.push({ texto: "Nome ou razão social na política de privacidade.", detalhe: "Quem deixa os dados precisa saber quem responde por eles.", onde: "privacidade" });
  if (semPreco.length) lista.push({ texto: `Preço de ${semPreco.map((p) => p.nome || "serviço sem nome").join(", ")}.`, onde: `produto:${semPreco[0].id}`, grave: true });
  const semNome = visiveis.find((p) => !p.nome.trim() || !p.titulo.trim());
  if (semNome) lista.push({ texto: "Um serviço está sem nome ou sem título.", onde: `produto:${semNome.id}`, grave: true });
  if (!visiveis.length) lista.push({ texto: "Nenhum serviço em destaque visível.", onde: "produtos", grave: true });
  return lista;
}
function conferir() {
  if (!tela) return;
  const lista = faltas();
  tela.faltas.hidden = !lista.length;
  tela.faltas.replaceChildren(el("strong", {}, "Falta preencher"), el("ul", {}, lista.map((f) => el("li", {},
    el("button", { class: "link", onClick: () => abrirTrecho(f.onde) }, f.texto), f.detalhe ? el("span", {}, " " + f.detalhe) : null))));
}
function situacao(texto) {
  if (!tela) return;
  const pendente = mudou();
  tela.situacao.replaceChildren(
    el("span", { class: `etiqueta ${!publicado ? "" : pendente ? "andamento" : "ok"}` }, !publicado ? "Ainda não publicado pelo painel" : pendente ? "Mudanças não publicadas" : "Tudo publicado"),
    el("span", { class: "subtitulo" }, texto || (salvoEm ? `Rascunho salvo às ${salvoEm}` : publicadoEm ? `No ar desde ${fmtData(hojeISO(new Date(publicadoEm)))}` : "")));
  tela.publicar.disabled = !!publicado && !pendente;
}

/* ---------------- Campos ---------------- */
let contador = 0;
function campo(obj, chave, rotulo, { linhas = 0, tipo = "text", dica = "", ajuda = "", metade = false, opcoes = null, aoMudar = null, inputmode } = {}) {
  const id = `site-${chave}-${++contador}`;
  const entrada = opcoes ? el("select", { id }, opcoes.map(([v, r]) => el("option", { value: v, selected: v === obj[chave] }, r)))
    : linhas ? el("textarea", { id, rows: linhas, placeholder: dica }) : el("input", { id, type: tipo, placeholder: dica, inputmode });
  if (!opcoes) entrada.value = obj[chave] ?? "";
  entrada.addEventListener("input", () => { obj[chave] = entrada.value; aoMudar?.(); editou(); });
  return el("label", { class: `campo${metade ? " metade" : ""}`, for: id }, el("span", {}, rotulo), entrada, ajuda ? el("small", { class: "site-ajuda" }, ajuda) : null);
}
function chave(obj, nome, rotulo, aoMudar) {
  const entrada = el("input", { type: "checkbox", role: "switch", class: "site-chave", checked: obj[nome] !== false && !!obj[nome] });
  entrada.addEventListener("change", () => { obj[nome] = entrada.checked; aoMudar?.(); editou(); });
  return el("label", { class: "campo-check site-liga" }, entrada, el("span", {}, rotulo));
}
const grade = (...filhos) => el("div", { class: "form-grade" }, filhos);

function botoesOrdem(lista, i, refazer, nome, { excluir = true } = {}) {
  const mover = (d) => { [lista[i], lista[i + d]] = [lista[i + d], lista[i]]; refazer(); editou(); };
  return el("span", { class: "site-ordem" },
    el("button", { type: "button", class: "icone", "aria-label": `Subir ${nome}`, disabled: i === 0, onClick: () => mover(-1) }, "↑"),
    el("button", { type: "button", class: "icone", "aria-label": `Descer ${nome}`, disabled: i === lista.length - 1, onClick: () => mover(1) }, "↓"),
    excluir ? el("button", { type: "button", class: "icone", "aria-label": `Excluir ${nome}`, onClick: () => {
      const [item] = lista.splice(i, 1); refazer(); editou();
      avisar("Item excluído.", "ok", { desfazer: async () => { lista.splice(i, 0, item); desenharBlocos(); editou(); } });
    } }, "✕") : null);
}
/** Lista editável de itens. `campos(item)` devolve os campos; `novo()` cria um item vazio. */
function lista(itens, campos, novo, rotuloNovo, nomeItem) {
  const caixa = el("div", { class: "site-lista" });
  const refazer = () => caixa.replaceChildren(...itens.map((item, i) => el("div", { class: "site-item" }, el("div", { class: "site-item-campos" }, campos(item, i)), botoesOrdem(itens, i, refazer, `${nomeItem} ${i + 1}`))),
    el("button", { type: "button", class: "secundario mini", onClick: () => { itens.push(novo()); refazer(); editou(); [...caixa.querySelectorAll(".site-item")].pop()?.querySelector("input, textarea")?.focus(); } }, rotuloNovo));
  refazer();
  return caixa;
}

/* ---------------- Imagens ---------------- */
/** Reduz a imagem e mantém o fundo transparente quando ela tem (recorte). */
async function prepararImagem(arquivo) {
  const img = await carregarImagem(typeof arquivo === "string" ? arquivo : await lerComoDataURL(arquivo));
  let lado = 1200, qualidade = 0.86;
  for (let tentativa = 0; tentativa < 7; tentativa++) {
    const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * escala)); c.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const pontos = ctx.getImageData(0, 0, c.width, c.height).data;
    let recorte = false;
    for (let i = 3; i < pontos.length; i += 4 * 7) if (pontos[i] < 200) { recorte = true; break; }
    // Navegador que não grava WebP devolve PNG: com recorte serve; sem recorte, JPEG
    let url = c.toDataURL("image/webp", qualidade);
    if (!url.startsWith("data:image/webp") && !recorte) url = c.toDataURL("image/jpeg", qualidade);
    if ((url.length * 3) / 4 <= LIMITE_IMAGEM) return { url, recorte };
    lado = Math.round(lado * 0.8); qualidade = Math.max(0.6, qualidade - 0.06);
  }
  throw new Error("a imagem é pesada demais, mesmo reduzida.");
}
/** Guarda a imagem no banco e devolve o id ("img-…"). */
async function guardarImagem(origem) {
  const { url, recorte } = await prepararImagem(origem);
  const id = `img-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  await salvarSub(COL, { dados: url }, id);
  idsImagens = [...idsImagens, id];
  await salvarSub(COL, { ids: idsImagens }, "imagens");
  imagens.set(id, url);
  return { id, recorte };
}
/** Só uma imagem (logo do cliente, foto da pessoa): mostra a atual, troca ou tira. */
function umaImagem(obj, rotulo, refazer) {
  const arquivo = el("input", { type: "file", accept: "image/*", hidden: true, onChange: async () => {
    if (!arquivo.files[0]) return;
    botao.disabled = true;
    try { obj.imagem = (await guardarImagem(arquivo.files[0])).id; refazer(); editou(); }
    catch (e) { avisar("Não consegui enviar: " + e.message, "erro"); botao.disabled = false; }
  } });
  const botao = el("button", { type: "button", class: "secundario mini", onClick: () => arquivo.click() }, obj.imagem ? "Trocar" : "Enviar imagem");
  const quadro = el("span", { class: `site-mini${obj.escuro ? " cor-roxo" : ""}` });
  if (obj.imagem) buscarImagem(obj.imagem).then((d) => d && quadro.replaceChildren(el("img", { src: d, alt: "" })));
  return el("div", { class: "campo" }, el("span", {}, rotulo), el("div", { class: "acoes-criativos" }, obj.imagem ? quadro : null, botao, arquivo,
    obj.imagem ? el("button", { type: "button", class: "link", onClick: () => { obj.imagem = ""; refazer(); editou(); } }, "Tirar") : null));
}

/* ---------------- Puxar do Studio ---------------- */
/** O cliente marcou, numa proposta aceita ou no contrato, que autoriza a divulgação? */
const autorizou = (clienteId) => [...dados.orcamentos, ...dados.contratos].some((o) => (o.clienteId || o.id) === clienteId && (o.respostaProposta?.autorizaPortfolio || o.assinados && o.autorizaPortfolio));
function puxarClientes(refazer) {
  const jaTem = new Set(conteudo.clientes.itens.map((i) => i.nome));
  const opcoes = dados.clientes.filter((c) => c.ativo !== false).flatMap((c) => [c, ...marcasDo(c.id).map((m) => ({ ...m, clienteId: c.id }))])
    .filter((x) => !jaTem.has(x.nome)).sort((a, b) => !!b.logo - !!a.logo || a.nome.localeCompare(b.nome, "pt-BR"));
  const marcados = new Set();
  const botao = el("button", { class: "confirmar", onClick: async () => {
    if (!marcados.size) { avisar("Marque pelo menos um cliente.", "erro"); return; }
    botao.disabled = true;
    try {
      for (const x of marcados) conteudo.clientes.itens.push({ nome: x.nome, servico: "", depoimento: "", autor: "", escuro: false, imagem: x.logo ? (await guardarImagem(x.logo)).id : "" });
      fechar(); refazer(); editou();
      avisar(`${plural(marcados.size, "cliente", "clientes")} na página. Confira na prévia e publique.`);
    } catch (e) { avisar("Não consegui trazer: " + e.message, "erro"); botao.disabled = false; }
  } }, "Pôr na página");
  const fechar = abrirModal("Clientes do Studio", el("div", {},
    el("p", {}, "Marque quem pode aparecer na landing. Só o nome e a logo vão para a página, depois que você publicar."),
    opcoes.length ? el("div", { class: "site-escolha" }, opcoes.map((x) => el("label", {},
      el("input", { type: "checkbox", onChange: (e) => (e.target.checked ? marcados.add(x) : marcados.delete(x)) }),
      el("span", { class: "site-mini" }, x.logo ? el("img", { src: x.logo, alt: "" }) : null),
      el("span", {}, el("strong", {}, x.nome), el("small", { class: "site-ajuda" }, [x.logo ? "" : "sem logo no Studio", autorizou(x.clienteId || x.id) ? "autorizou a divulgação" : "sem autorização registrada: confirme antes"].filter(Boolean).join(" · "))))))
      : el("p", {}, "Todos os clientes ativos já estão na página."),
    el("div", { class: "acoes" }, el("span", { class: "espaco" }), botao)), { largo: true });
}
function puxarPessoa(refazer) {
  const pessoas = dados.membros.filter((m) => m.status === "ativo" && m.papel !== "cliente");
  const fechar = abrirModal("Quem aparece na página", el("div", { class: "site-escolha" }, pessoas.map((m) => el("button", { type: "button", class: "secundario", onClick: async (e) => {
    e.currentTarget.disabled = true;
    const p = conteudo.sobre.pessoa;
    p.nome = m.nome || "";
    try {
      // Foto do Google é um endereço: baixa antes de guardar
      if (m.foto) p.imagem = (await guardarImagem(m.foto.startsWith("data:") ? m.foto : new File([await (await fetch(m.foto)).blob()], "foto"))).id;
    } catch { avisar("Trouxe o nome, mas não consegui usar a foto. Envie a imagem pelo botão.", "erro"); }
    fechar(); refazer(); editou();
  } }, el("span", { class: "site-mini" }, m.foto ? el("img", { src: m.foto, alt: "", referrerpolicy: "no-referrer" }) : null), m.nome || m.email))));
}

function escolherImagem(p, refazer) {
  const caixa = el("div", { class: "site-imagens", role: "radiogroup", "aria-label": "Imagem" });
  const opcao = (id, rotulo, src) => el("button", { type: "button", role: "radio", "aria-checked": String((p.imagem || "") === id), class: `site-imagem${(p.imagem || "") === id ? " ativa" : ""}`, title: rotulo, "aria-label": rotulo,
    onClick: () => { p.imagem = id; desenhar(); refazer(); editou(); } }, src ? el("img", { src, alt: "" }) : el("span", {}, rotulo));
  const arquivo = el("input", { type: "file", accept: "image/*", hidden: true, onChange: async () => {
    const f = arquivo.files[0]; if (!f) return;
    enviar.disabled = true; enviar.textContent = "Enviando…";
    try {
      const { id, recorte } = await guardarImagem(f);
      p.imagem = id; p.posicao = recorte ? "solta" : "foto";
      refazer(); editou();
    } catch (e) { avisar("Não consegui enviar: " + e.message, "erro"); desenhar(); }
  } });
  const enviar = el("button", { type: "button", class: "site-imagem site-enviar", onClick: () => arquivo.click() }, "+ Enviar");
  const desenhar = () => {
    enviar.disabled = false; enviar.textContent = "+ Enviar";
    const enviadas = idsImagens.filter((id) => imagens.has(id));
    caixa.replaceChildren(...Object.entries(IMAGENS).map(([id, i]) => opcao(id, i.rotulo, i.src)), ...enviadas.map((id, n) => opcao(id, `Imagem enviada ${n + 1}`, imagens.get(id))), opcao("", "Sem imagem"), enviar, arquivo);
  };
  desenhar();
  if (idsImagens.some((id) => !imagens.has(id))) Promise.all(idsImagens.map(buscarImagem)).then(desenhar);
  return el("div", { class: "campo" }, el("span", {}, "Imagem"), caixa, el("small", { class: "site-ajuda" }, "PNG com fundo transparente vira recorte, como as artes. Foto comum ganha cantos arredondados."));
}
const miniatura = (p) => {
  const src = IMAGENS[p.imagem]?.src || imagens.get(p.imagem);
  const img = el("span", { class: `site-mini cor-${p.cor}` }, src ? el("img", { src, alt: "" }) : null);
  if (!src && p.imagem) buscarImagem(p.imagem).then((d) => d && img.replaceChildren(el("img", { src: d, alt: "" })));
  return img;
};

/* ---------------- Blocos do editor ---------------- */
function bloco(chaveBloco, titulo, resumo, conteudoBloco) {
  const caixa = el("details", { class: "bloco recolhivel", "data-bloco": chaveBloco, open: abertos.has(chaveBloco) || null },
    el("summary", {}, el("div", {}, el("h2", {}, titulo), resumo ? el("span", { class: "subtitulo" }, resumo) : null)), el("div", {}, conteudoBloco()));
  caixa.addEventListener("toggle", () => { if (caixa.open) abertos.add(chaveBloco); else abertos.delete(chaveBloco); });
  return caixa;
}

function blocoCampanha() {
  const k = conteudo.campanha;
  const aviso = el("p", { class: "site-ajuda" });
  const atualizar = () => { aviso.textContent = !k.ativa ? "Desligada: o site mostra as perguntas e os títulos permanentes, sem preço (a não ser nos serviços marcados para mostrar sempre)."
    : !k.ate ? "Ligada, sem data para terminar. Escolha uma data para ela sair do ar sozinha."
    : !campanhaValendo(conteudo) ? "A data já passou: o site voltou sozinho para a versão permanente."
    : `Ligada. Depois de ${fmtData(k.ate)}${diasAte(k.ate) ? ` (daqui a ${plural(diasAte(k.ate), "dia", "dias")})` : " (hoje)"} o site volta sozinho para a versão permanente.`; };
  atualizar();
  return bloco("campanha", "Campanha", "Preços, selo e títulos de época", () => [
    chave(k, "ativa", "Campanha ligada", atualizar), aviso,
    grade(campo(k, "selo", "Selo", { metade: true, dica: "Ex.: Condição especial de fim de ano" }), campo(k, "ate", "Vale até (inclusive)", { tipo: "date", metade: true, aoMudar: atualizar }))]);
}

const slug = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);
function idNovo(nome) {
  const base = slug(nome) || "servico"; let id = base, n = 2;
  while (conteudo.produtos.some((p) => p.id === id) || ["duvidas", "pagina", "como-trabalhamos", "servicos-principais", "fale", "clientes"].includes(id)) id = `${base}-${n++}`;
  return id;
}
function editorProduto(p, i, refazer) {
  const lista_ = conteudo.produtos, chaveBloco = `produto:${p.id}`;
  const nome = el("strong", {}), resumo = el("span", { class: "subtitulo" });
  const atualizar = () => {
    nome.textContent = p.nome || "Sem nome";
    const v = lerPreco(p.preco);
    resumo.textContent = [p.visivel === false ? "Oculto" : null, v ? (v.livre || `R$ ${v.inteiro},${v.centavos}`) : "sem preço", p.mostrarPreco === "sempre" ? "preço sempre visível" : p.mostrarPreco === "nunca" ? "preço oculto" : "preço na campanha"].filter(Boolean).join(" · ");
  };
  atualizar();
  const caixa = el("details", { class: `site-produto${p.visivel === false ? " oculto" : ""}`, "data-bloco": chaveBloco, open: abertos.has(chaveBloco) || null },
    el("summary", {}, miniatura(p), el("span", { class: "site-produto-nome" }, nome, resumo)),
    el("div", { class: "site-produto-corpo" },
      chave(p, "visivel", "Aparece no site", () => { atualizar(); caixa.classList.toggle("oculto", p.visivel === false); }),
      grade(
        campo(p, "nome", "Nome do serviço", { metade: true, aoMudar: atualizar }),
        campo(p, "nomeCampanha", "Nome durante a campanha", { metade: true, dica: "Em branco, usa o mesmo" }),
        campo(p, "titulo", "Título", { linhas: 2 }),
        campo(p, "tituloCampanha", "Título durante a campanha", { linhas: 2, dica: "Em branco, usa o mesmo" }),
        campo(p, "texto", "Texto", { linhas: 4 }),
        el("div", { class: "campo" }, el("span", {}, "O que está incluído"),
          lista(p.itens, (_, n) => { const obj = { get v() { return p.itens[n]; }, set v(x) { p.itens[n] = x; } }; return campo(obj, "v", `Item ${n + 1}`, { linhas: 1 }); }, () => "", "+ Item", "item")),
        campo(p, "nota", "Observação (letra menor)", { linhas: 2 }),
        el("h3", { class: "form-secao" }, "Preço"),
        campo(p, "preco", "Valor", { metade: true, inputmode: "decimal", dica: "Ex.: 100 ou sob consulta", aoMudar: atualizar }),
        campo(p, "mostrarPreco", "Mostrar o preço", { metade: true, opcoes: [["campanha", "Só durante a campanha"], ["sempre", "Sempre"], ["nunca", "Nunca"]], aoMudar: atualizar }),
        campo(p, "antesDoPreco", "Antes do valor", { metade: true, dica: "Ex.: A partir de" }),
        campo(p, "depoisDoPreco", "Depois do valor", { metade: true, dica: "Ex.: por mês" }),
        el("h3", { class: "form-secao" }, "Botão do WhatsApp"),
        campo(p, "botao", "Texto do botão"),
        campo(p, "mensagem", "Mensagem que já vai escrita", { linhas: 2 }),
        el("h3", { class: "form-secao" }, "Aparência"),
        el("div", { class: "campo" }, el("span", {}, "Cor do fundo"), el("div", { class: "site-cores", role: "radiogroup", "aria-label": "Cor do fundo" }, CORES.map(([v, r]) =>
          el("button", { type: "button", role: "radio", "aria-checked": String(p.cor === v), class: `site-cor cor-${v}${p.cor === v ? " ativa" : ""}`, onClick: () => { p.cor = v; refazer(); editou(); } }, r)))),
        escolherImagem(p, refazer),
        campo(p, "posicao", "Posição da imagem", { opcoes: POSICOES })),
      el("div", { class: "acoes" },
        el("button", { type: "button", class: "secundario mini", onClick: () => { const copia = { ...structuredClone(p), id: idNovo(p.nome), nome: `${p.nome} (cópia)`, visivel: false }; lista_.splice(i + 1, 0, copia); abertos.add(`produto:${copia.id}`); refazer(); editou(); avisar("Cópia criada, oculta até você ligar."); } }, "Duplicar"),
        el("span", { class: "espaco" }),
        el("button", { type: "button", class: "perigo-texto", onClick: () => { lista_.splice(i, 1); refazer(); editou(); avisar(`"${p.nome}" excluído.`, "ok", { desfazer: async () => { lista_.splice(i, 0, p); desenharBlocos(); editou(); } }); } }, "Excluir serviço"))));
  caixa.addEventListener("toggle", () => { if (caixa.open) { abertos.add(chaveBloco); mandarPrevia(chaveBloco); } else abertos.delete(chaveBloco); });
  return el("div", { class: "site-produto-linha" }, caixa, botoesOrdem(lista_, i, refazer, `serviço em destaque ${i + 1}`, { excluir: false }));
}
function blocoProdutos() {
  const caixa = el("div", { class: "site-produtos" });
  const refazer = () => caixa.replaceChildren(...conteudo.produtos.map((p, i) => editorProduto(p, i, refazer)),
    el("button", { type: "button", class: "secundario", onClick: () => {
      const cor = CORES.map(([v]) => v)[conteudo.produtos.length % CORES.length];
      const p = { id: idNovo("servico"), visivel: true, cor, imagem: "", posicao: "solta", nome: "", nomeCampanha: "", titulo: "", tituloCampanha: "", texto: "", itens: [""], nota: "", preco: "", antesDoPreco: "", depoisDoPreco: "", mostrarPreco: "sempre", botao: "Quero saber mais", mensagem: "Oi! Vim pelo site da Hyper e quero saber mais." };
      conteudo.produtos.push(p); abertos.add(`produto:${p.id}`); refazer(); editou();
      caixa.querySelector(`[data-bloco="produto:${p.id}"] input[type=text]`)?.focus();
    } }, "+ Novo serviço em destaque"));
  refazer();
  return bloco("produtos", "Serviços em destaque", "Os principais, com foto, preço e botão", () => caixa);
}

function desenharBlocos() {
  const c = conteudo;
  const rolagem = document.scrollingElement.scrollTop;
  tela.blocos.replaceChildren(
    blocoCampanha(), blocoProdutos(),
    bloco("topo", "Topo da página", "Frase principal", () => grade(campo(c.topo, "titulo", "Título", { linhas: 2 }), campo(c.topo, "texto", "Texto", { linhas: 2 }), campo(c.topo, "botao", "Botão (no computador)"))),
    bloco("servicos", "Outros serviços", "Lista simples, cada um abre o WhatsApp", () => [chave(c.servicos, "visivel", "Mostrar no site"), grade(campo(c.servicos, "titulo", "Título")),
      lista(c.servicos.itens, (s) => [campo(s, "nome", "Serviço"), campo(s, "texto", "Descrição")], () => ({ nome: "", texto: "" }), "+ Serviço", "serviço")]),
    bloco("clientes", "Clientes e depoimentos", "Logos e o que eles dizem", () => [chave(c.clientes, "visivel", "Mostrar no site"),
      el("p", { class: "site-ajuda" }, "Com depoimento, o cliente aparece como citação. Sem, aparece só a logo. Mostre só quem autorizou."),
      el("button", { type: "button", class: "secundario", onClick: () => puxarClientes(desenharBlocos) }, "Escolher dos clientes do Studio"),
      grade(campo(c.clientes, "titulo", "Título"), campo(c.clientes, "texto", "Texto (opcional)", { linhas: 2 })),
      lista(c.clientes.itens, (x) => [campo(x, "nome", "Cliente"), campo(x, "servico", "O que a Hyper faz para ele", { dica: "Ex.: Conteúdo e tráfego pago" }),
        campo(x, "depoimento", "Depoimento (palavras do cliente)", { linhas: 3 }), campo(x, "autor", "Quem disse", { dica: "Nome e função" }),
        umaImagem(x, "Logo", desenharBlocos), chave(x, "escuro", "Logo clara: usar fundo escuro", () => desenharBlocos())],
      () => ({ nome: "", servico: "", depoimento: "", autor: "", imagem: "", escuro: false }), "+ Cliente", "cliente")]),
    bloco("sobre", "Como trabalhamos", "Texto, etapas e quem faz", () => [chave(c.sobre, "visivel", "Mostrar no site"), grade(campo(c.sobre, "titulo", "Título"), campo(c.sobre, "texto", "Texto", { linhas: 4 }),
        el("h3", { class: "form-secao" }, "Quem está por trás"),
        el("div", { class: "campo" }, el("button", { type: "button", class: "secundario", onClick: () => puxarPessoa(desenharBlocos) }, "Usar o meu perfil do Studio")),
        campo(c.sobre.pessoa, "nome", "Nome", { metade: true }), campo(c.sobre.pessoa, "papel", "Função", { metade: true, dica: "Ex.: Fundador da Hyper" }), umaImagem(c.sobre.pessoa, "Foto", desenharBlocos),
        el("h3", { class: "form-secao" }, "Etapas")),
      lista(c.sobre.etapas, (s) => [campo(s, "nome", "Etapa"), campo(s, "texto", "Descrição")], () => ({ nome: "", texto: "" }), "+ Etapa", "etapa")]),
    bloco("duvidas", "Dúvidas", "Perguntas e respostas", () => [chave(c.duvidas, "visivel", "Mostrar no site"), grade(campo(c.duvidas, "titulo", "Título")),
      lista(c.duvidas.itens, (s) => [campo(s, "pergunta", "Pergunta"), campo(s, "resposta", "Resposta", { linhas: 3 })], () => ({ pergunta: "", resposta: "" }), "+ Pergunta", "pergunta")]),
    bloco("final", "Final da página", "Último convite", () => grade(campo(c.final, "titulo", "Título", { linhas: 2 }), campo(c.final, "texto", "Texto", { linhas: 2 }), campo(c.final, "botao", "Botão"))),
    bloco("formulario", "Formulário de contato", "Quem preenche aparece em Leads", () => [chave(c.formulario, "visivel", "Mostrar no site"), grade(
      campo(c.formulario, "titulo", "Título"), campo(c.formulario, "texto", "Texto", { linhas: 2 }), campo(c.formulario, "botao", "Botão"), campo(c.formulario, "aviso", "Aviso sobre os dados"),
      campo(c.formulario, "sucessoTitulo", "Título depois de enviar"), campo(c.formulario, "sucessoTexto", "Texto depois de enviar", { linhas: 2 }))]),
    bloco("rastreio", "Anúncios e medição", "Pixel da Meta e Google", () => grade(
      campo(c.rastreio, "pixel", "ID do Pixel da Meta", { metade: true, inputmode: "numeric", dica: "Só números" }),
      campo(c.rastreio, "google", "ID do Google", { metade: true, dica: "G-… ou AW-…" }),
      el("p", { class: "site-ajuda campo" }, "Em branco, nada é medido. Preenchidos, o site pergunta sobre cookies e, só para quem aceitar, registra visitas, toques no WhatsApp e formulários enviados."))),
    bloco("privacidade", "Política de privacidade", "Quem responde pelos dados", () => [el("p", { class: "site-ajuda" }, "O texto da política já está pronto em ", el("a", { href: "/privacidade/", target: "_blank", rel: "noopener" }, "/privacidade"), " e muda sozinho se você ligar a medição. Complete com quem responde pela Hyper."), grade(
      campo(c.privacidade, "responsavel", "Nome ou razão social", { metade: true }), campo(c.privacidade, "documento", "CNPJ (opcional)", { metade: true }))]),
    bloco("contato", "Contato e links", "WhatsApp, redes sociais, e-mail e Hyper Studio", () => [grade(
      campo(c.contato, "whatsapp", "WhatsApp com DDD", { metade: true, tipo: "tel", dica: "(00) 00000-0000" }),
      campo(c.contato, "usuarioWhatsapp", "Usuário do WhatsApp", { metade: true, dica: "usuário, sem @", ajuda: "Aparece no rodapé. Os botões usam o número, que permite a mensagem pronta." }),
      campo(c.contato, "instagram", "Instagram", { metade: true, dica: "usuário, sem @" }),
      campo(c.contato, "facebook", "Facebook", { metade: true, dica: "usuário da página" }),
      campo(c.contato, "tiktok", "TikTok", { metade: true, dica: "usuário, sem @" }),
      campo(c.contato, "linkedin", "LinkedIn", { metade: true, dica: "endereço da página da empresa" }),
      campo(c.contato, "email", "E-mail", { metade: true, tipo: "email", dica: "Em branco, não aparece" }),
      campo(c.contato, "mensagem", "Mensagem dos botões gerais", { linhas: 2 })),
      chave(c.contato, "mostrarStudio", "Mostrar o link do Hyper Studio")]));
  document.scrollingElement.scrollTop = rolagem;
}

/* ---------------- Tela ---------------- */
export function render({ renderizar }) {
  if (!conteudo) {
    carregar().then(renderizar).catch((e) => { avisar("Não consegui abrir o site: " + e.message, "erro"); });
    return el("div", { class: "tela" }, cabecalho("Site", "Carregando…"));
  }
  tela = {};
  tela.situacao = el("div", { class: "site-situacao", role: "status" });
  tela.publicar = el("button", { class: "confirmar", onClick: publicar }, "Publicar");
  tela.faltas = el("div", { class: "site-faltas" });
  tela.blocos = el("div", { class: "site-blocos" });
  tela.quadro = el("iframe", { src: "/?previa=1", title: "Prévia do site" });
  tela.moldura = el("div", { class: "site-moldura" }, tela.quadro);
  tela.abas = el("div", { class: "abas site-abas" }, [["editar", "Editar"], ["previa", "Prévia"]].map(([v, r]) => el("button", { "data-aba": v, onClick: () => mudarAba(v) }, r)));
  const aparelhos = el("div", { class: "abas" }, [["celular", "Celular"], ["computador", "Computador"]].map(([v, r]) => el("button", { class: v === aparelho ? "ativa" : "", onClick: (e) => {
    aparelho = v; aparelhos.querySelectorAll("button").forEach((b) => b.classList.toggle("ativa", b === e.currentTarget)); tela.moldura.dataset.aparelho = v; ajustarQuadro();
  } }, r)));
  tela.moldura.dataset.aparelho = aparelho;
  tela.raiz = el("div", { class: "tela tela-larga tela-site", "data-fixa": "site" },
    cabecalho("Site", "A página que o cliente abre no domínio da Hyper.",
      el("a", { class: "site-ver", href: "/", target: "_blank", rel: "noopener" }, "Ver o site ↗"),
      el("button", { class: "secundario", onClick: historico }, "Versões"),
      el("button", { class: "secundario negar", onClick: descartar }, "Descartar rascunho")),
    (tela.barra = el("div", { class: "site-barra" }, tela.abas, tela.situacao, tela.publicar)),
    (tela.colunas = el("div", { class: "site-colunas" },
      el("div", { class: "site-editor" }, tela.faltas, tela.blocos),
      el("aside", { class: "site-previa" }, el("div", { class: "site-previa-topo" }, aparelhos, el("span", { class: "subtitulo" }, "Toque num trecho para editar")), tela.moldura))));
  desenharBlocos(); conferir(); situacao();
  mudarAba(aba);
  new ResizeObserver(ajustarQuadro).observe(tela.moldura);
  return tela.raiz;
}
