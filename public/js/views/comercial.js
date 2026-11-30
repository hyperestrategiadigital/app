// Contratos e orçamentos gerados pelo app (só administradores), e a aba Configurar do Financeiro:
// dados da Hyper, serviços e preços, despesas fixas, reserva, modelo do contrato e importação da planilha.
import { el, avisar, formulario, abrirModal, confirmar, fecharModais, hojeISO, fmtMoeda, normalizar } from "../ui.js";
import { dados, porId, contrato, salvarComId, criar, atualizar, opcoesClientes } from "../db.js";
import { STATUS_ORCAMENTO, CATEGORIAS_FIN } from "../constantes.js";
import { tabelasPreco, precoNa, lerTabelaColada, juntarTabela } from "../comercial.js";
import { configComercial, servicosCatalogo, servicoPorNome, SERVICOS_PADRAO, MODELO_CONTRATO, textoContrato, documentoContrato, abrirParaPDF, baixarWord, totaisOrcamento, documentoOrcamento, despesasFixas, textoPagamento, entregasDe } from "../comercial.js";

import { garantirMes } from "../recorrencias.js";

const proximoMes = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString().slice(0, 10); };
const nomeArquivo = (s) => normalizar(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Serviços do catálogo que combinam com os serviços marcados na ficha do cliente. */
function sugerirServicos(c) {
  const s = (c?.servicos || []).join(" ").toLowerCase();
  const ids = [];
  if (/meta|google|tráfego/.test(s)) ids.push("trafego");
  if (/social/.test(s)) ids.push("social");
  if (/vídeo/.test(s)) ids.push("video");
  if (/site|lp/.test(s)) ids.push("manutencao-lp");
  return servicosCatalogo().filter((x) => ids.includes(x.id)).map((x) => x.nome);
}

/* ---------------- Contrato ---------------- */

export async function abrirGeradorContrato(clienteId, base = {}) {
  const c = porId("clientes", clienteId);
  const k = contrato(clienteId);
  const salvo = k.dadosContrato || {};
  if (!configComercial().contratada?.nome) avisar("Dica: preencha os dados da Hyper em Financeiro → Configurar para sair no contrato.", "erro");
  const nomes = servicosCatalogo().map((s) => s.nome);
  const temTrafego = (v) => (v.servicos || []).some((n) => servicoPorNome(n)?.trafego);
  const temUnico = (v) => (v.servicos || []).some((n) => servicoPorNome(n)?.tipo === "unico");
  const promessa = formulario(`Contrato · ${c?.nome || ""}`, [
    { tipo: "secao", rotulo: "Contratante" },
    { nome: "contratante", rotulo: "Nome ou razão social", obrigatorio: true, largura: "metade", dica: "Como está no CNPJ ou no documento" },
    { nome: "documento", rotulo: "CNPJ ou CPF", largura: "metade", dica: "CNPJ 00.000.000/0001-00" },
    { tipo: "secao", rotulo: "Serviços" },
    { nome: "servicos", rotulo: "O que entra no contrato", tipo: "multi", opcoes: nomes },
    { tipo: "secao", rotulo: "Valores" },
    { nome: "desconto", rotulo: "Desconto sobre a tabela (%)", tipo: "number", largura: "metade", dica: "0" },
    { nome: "mensalidade", rotulo: "Valor mensal (R$)", tipo: "number", largura: "metade" },
    { nome: "pagamento", rotulo: "Pagamento", tipo: "select", opcoes: [["pos", "Pós-pago (paga o mês que passou)"], ["pre", "Pré-pago (paga antes)"], ["", "Não citar"]], largura: "metade" },
    { nome: "diaVencimento", rotulo: "Vencimento (dia)", tipo: "number", largura: "metade" },
    { nome: "vencimentoUtil", rotulo: "Contar em dias úteis (ex.: 5º dia útil)", tipo: "checkbox", largura: "metade" },
    { nome: "valorUnico", rotulo: "Valor do projeto único (R$)", tipo: "number", largura: "metade", mostrarSe: temUnico },
    { nome: "condicaoUnico", rotulo: "Como paga o projeto", largura: "metade", mostrarSe: temUnico, dica: "50% na aprovação e 50% na entrega" },
    { nome: "verba", rotulo: "Verba de anúncios prevista (opcional)", dica: "Ex.: R$ 600,00 por mês", mostrarSe: temTrafego },
    { tipo: "secao", rotulo: "Prazo" },
    { nome: "inicio", rotulo: "Início", tipo: "date", largura: "metade" },
    { nome: "meses", rotulo: "Duração (meses)", tipo: "number", largura: "metade" },
    { nome: "data", rotulo: "Data da assinatura", tipo: "date", largura: "metade" }
  ], {
    contratante: salvo.contratante || "", documento: salvo.documento || "",
    servicos: base.servicos || salvo.servicos || sugerirServicos(c),
    mensalidade: base.mensalidade ?? k.mensalidade ?? null, valorUnico: base.valorUnico ?? salvo.valorUnico ?? null,
    condicaoUnico: salvo.condicaoUnico || "50% na aprovação e 50% na entrega",
    pagamento: k.pagamento ?? "pos", diaVencimento: k.diaVencimento || 5, vencimentoUtil: k.vencimentoUtil ?? !k.diaVencimento,
    verba: salvo.verba || k.verbaAnuncios || "", inicio: salvo.inicio || proximoMes(), meses: salvo.meses || 12, data: hojeISO(),
    desconto: base.desconto ?? salvo.desconto ?? 0
  }, { rotuloSalvar: "Ver contrato", largo: true });
  ligarPrecos([...document.querySelectorAll(".modal form")].pop(), { preencher: base.mensalidade == null && base.valorUnico == null && !k.mensalidade });
  const v = await promessa;
  if (!v) return;
  if (!v.servicos.length) { avisar("Marque pelo menos um serviço.", "erro"); return abrirGeradorContrato(clienteId, base); }
  // Guarda o que foi usado: o próximo contrato do cliente já vem preenchido, e a mensalidade alimenta o Financeiro
  const { data, ...guardar } = v;
  await salvarComId("contratos", clienteId, {
    clienteId, dadosContrato: { ...guardar, geradoEm: Date.now() },
    ...(Number(v.mensalidade) > 0 ? { mensalidade: Number(v.mensalidade) } : {}),
    diaVencimento: Number(v.diaVencimento) || 5, vencimentoUtil: !!v.vencimentoUtil, pagamento: v.pagamento, verbaAnuncios: v.verba || ""
  });
  previaContrato(`Contrato ${c?.nome || ""}`, textoContrato({ ...v, data: data || hojeISO() }));
}

/** Preço de tabela dos serviços marcados (Financeiro → Configurar). */
export function precoTabela(nomes = []) {
  const servicos = nomes.map(servicoPorNome).filter(Boolean);
  const soma = (unico) => servicos.filter((s) => (s.tipo === "unico") === unico).reduce((t, s) => t + (Number(s.preco) || 0), 0);
  return { mensal: soma(false), unico: soma(true), semPreco: servicos.filter((s) => !(Number(s.preco) > 0)).map((s) => s.nome) };
}

/**
 * No formulário do contrato: marcar serviços ou mudar o desconto preenche os valores com a tabela de preços.
 * Dá para digitar outro valor por cima (combo, promoção); o resumo mostra o desconto que ficou.
 */
function ligarPrecos(form, { preencher }) {
  if (!form) return;
  const campo = (n) => form.querySelector(`#f-${n}`);
  const info = el("div", { class: "tabela-precos" });
  campo("mensalidade").closest("label").before(info);
  const arred = (x) => Math.round(x * 100) / 100;
  const aplicar = () => {
    const v = form.lerValores();
    const t = precoTabela(v.servicos);
    const d = Math.min(Math.max(Number(v.desconto) || 0, 0), 100) / 100;
    if (t.mensal) campo("mensalidade").value = arred(t.mensal * (1 - d));
    if (t.unico && campo("valorUnico")) campo("valorUnico").value = arred(t.unico * (1 - d));
    resumo();
  };
  const resumo = () => {
    const v = form.lerValores();
    const t = precoTabela(v.servicos);
    const partes = [];
    if (t.mensal) {
      const real = Number(v.mensalidade) || 0;
      const desc = t.mensal ? Math.round((1 - real / t.mensal) * 1000) / 10 : 0;
      partes.push(el("span", {}, "Tabela: ", el("strong", {}, `${fmtMoeda(t.mensal)}/mês`),
        real && Math.abs(real - t.mensal) > 0.009 ? ` → ${fmtMoeda(real)}/mês (${desc > 0 ? `${String(desc).replace(".", ",")}% de desconto` : `${String(-desc).replace(".", ",")}% acima da tabela`})` : ""));
    }
    if (t.unico) {
      const real = Number(v.valorUnico) || 0;
      partes.push(el("span", {}, "Projeto: ", el("strong", {}, fmtMoeda(t.unico)), real && Math.abs(real - t.unico) > 0.009 ? ` → ${fmtMoeda(real)}` : ""));
    }
    if (t.semPreco.length) partes.push(el("span", { class: "erro" }, `Sem preço na tabela: ${t.semPreco.join(", ")}.`));
    if (!(v.servicos || []).length) partes.push(el("span", { class: "subtitulo" }, "Marque os serviços para puxar os preços da tabela."));
    info.replaceChildren(...partes, el("a", { class: "link", href: "#/financeiro/configurar", onClick: () => fecharModais() }, "Editar a tabela de preços"));
  };
  form.querySelector("#f-servicos").addEventListener("change", aplicar);
  campo("desconto").addEventListener("input", aplicar);
  for (const n of ["mensalidade", "valorUnico"]) campo(n)?.addEventListener("input", resumo);
  if (preencher) aplicar(); else resumo();
}

function previaContrato(titulo, texto) {
  const area = el("textarea", { class: "previa-contrato", rows: 22, "aria-label": "Texto do contrato" });
  area.value = texto;
  const html = () => documentoContrato(titulo, area.value);
  abrirModal(titulo, el("div", {},
    el("p", { class: "subtitulo" }, "Confira e ajuste o texto aqui se precisar. Depois baixe em PDF (para enviar) ou em Word (para editar)."),
    area,
    el("div", { class: "acoes" },
      el("button", { class: "secundario", onClick: async () => { await navigator.clipboard.writeText(area.value).catch(() => {}); avisar("Texto copiado."); } }, "Copiar texto"),
      el("button", { class: "secundario", onClick: () => baixarWord(html(), nomeArquivo(titulo)) }, "⬇ Word"),
      el("button", { class: "confirmar", onClick: async () => { if (!(await abrirParaPDF(html()))) avisar("Permita pop-ups para este site para gerar o PDF.", "erro"); } }, "⬇ PDF"))),
  { largo: true });
}

/* ---------------- Orçamento ---------------- */

export function abrirOrcamentoNovo(o = {}) {
  const editando = !!o.id;
  const catalogo = servicosCatalogo();
  const estado = {
    para: o.para || "", clienteId: o.clienteId || "", titulo: o.titulo || "", data: o.data || hojeISO(), validade: o.validade ?? 15,
    desconto: o.desconto ?? 0, status: o.status || "rascunho", apresentacao: o.apresentacao || "", sobre: o.sobre || "",
    organizacao: o.organizacao ?? o.observacoes ?? "", parcelas: o.parcelas ?? 1, descontoAvista: o.descontoAvista ?? 0, condicoes: o.condicoes || "",
    itens: (o.itens || []).map((i) => ({ ...i, detalhes: [...(i.detalhes || (i.descricao ? [i.descricao] : []))] })),
    tabela: o.tabela || tabelasPreco()[0] || ""
  };
  if (!estado.itens.length) estado.itens.push(itemDe(catalogo[0], 1, estado.tabela));
  // Tabela de preço (ex.: a cidade): trocar refaz os preços dos itens que vêm da tabela
  const tabela = tabelasPreco().length ? el("select", { "aria-label": "Tabela de preço", onChange: (e) => {
    estado.tabela = e.target.value;
    for (const item of estado.itens) { const s = catalogo.find((x) => x.nome === item.nome); if (s && !s.sobConsulta) item.preco = precoNa(s, estado.tabela); }
    desenhar();
  } }, tabelasPreco().map((t) => el("option", { value: t, selected: t === estado.tabela }, t))) : null;
  // Serviços agrupados por categoria, com o preço da tabela escolhida
  const rotuloServico = (s) => `${s.nome} · ${s.sobConsulta ? "sob consulta" : precoNa(s, estado.tabela) ? `${fmtMoeda(precoNa(s, estado.tabela))}${s.tipo === "mensal" ? "/mês" : s.unidade ? ` / ${s.unidade.toLowerCase()}` : ""}` : "sem preço"}`;
  const opcoesServicos = (atual) => {
    const grupos = {};
    for (const s of catalogo) (grupos[s.categoria || ""] ??= []).push(s);
    const opcao = (s) => el("option", { value: s.nome, selected: s.nome === atual }, rotuloServico(s));
    return Object.entries(grupos).map(([cat, l]) => cat ? el("optgroup", { label: cat }, l.map(opcao)) : l.map(opcao)).flat();
  };

  const campo = (rotulo, entrada, largura = "metade") => el("label", { class: `campo ${largura}` }, el("span", {}, rotulo), entrada);
  const entrada = (k, { tag = "input", ...attrs } = {}) => {
    const i = el(tag, attrs);
    i.value = estado[k] ?? "";
    i.addEventListener("input", () => { estado[k] = attrs.type === "number" ? Number(i.value) || 0 : i.value; atualizarTotais(); });
    return i;
  };
  const cliente = el("select", { onChange: (e) => { estado.clienteId = e.target.value; if (!estado.para) { estado.para = porId("clientes", e.target.value)?.nome || ""; para.value = estado.para; } } },
    opcoesClientes().map(([v, r]) => el("option", { value: v, selected: v === estado.clienteId }, v ? r : "— Ainda não é cliente —")));
  const para = entrada("para", { placeholder: "Nome da empresa ou pessoa", required: true });
  const status = el("select", { onChange: (e) => (estado.status = e.target.value) }, STATUS_ORCAMENTO.map(([v, r]) => el("option", { value: v, selected: v === estado.status }, r)));
  const lista = el("div", { class: "itens-orcamento" });
  const totais = el("div", { class: "totais-orcamento" });
  const condicoes = entrada("condicoes", { tag: "textarea", rows: 2 });

  function atualizarTotais() {
    const t = totaisOrcamento(estado);
    totais.replaceChildren(...[
      t.unico ? el("strong", {}, `${fmtMoeda(t.unico)} no projeto`) : null,
      t.mensal ? el("strong", {}, `${fmtMoeda(t.mensal)}/mês`) : null,
      !t.mensal && !t.unico ? el("span", { class: "subtitulo" }, "Coloque os preços dos serviços.") : null,
      Number(estado.desconto) ? el("span", { class: "subtitulo" }, `com ${estado.desconto}% de desconto sobre a tabela`) : null].filter(Boolean));
    condicoes.placeholder = textoPagamento(estado) || "Ex.: Pagamento em 2x ou 5% de desconto à vista";
  }
  function desenhar() {
    lista.replaceChildren(...estado.itens.map((item, i) => {
      const nome = el("select", { "aria-label": "Serviço", onChange: (e) => {
        const s = catalogo.find((x) => x.nome === e.target.value);
        estado.itens[i] = s ? itemDe(s, item.qtd, estado.tabela) : { ...item, nome: "", detalhes: [] };
        desenhar();
      } }, [...opcoesServicos(item.nome),
        el("option", { value: "", selected: !catalogo.some((s) => s.nome === item.nome) }, "Outro (escrever)")]);
      const livre = el("input", { placeholder: "Nome do item (ex.: Produção de 2 vídeos)", value: item.nome, "aria-label": "Nome do item", onInput: (e) => (item.nome = e.target.value) });
      const num = (k, rotulo) => el("input", { type: "number", step: "0.01", min: "0", value: item[k] ?? "", "aria-label": rotulo, title: rotulo, onInput: (e) => { item[k] = Number(e.target.value) || 0; atualizarTotais(); } });
      const tipo = el("select", { "aria-label": "Cobrança", onChange: (e) => { item.tipo = e.target.value; atualizarTotais(); } },
        [["unico", "no projeto"], ["mensal", "por mês"]].map(([v, r]) => el("option", { value: v, selected: (item.tipo || "mensal") === v }, r)));
      const detalhes = el("textarea", { rows: 3, placeholder: "Entregas, uma por linha (aparecem no escopo)", "aria-label": "Entregas" });
      detalhes.value = (item.detalhes || []).join("\n");
      detalhes.addEventListener("input", () => (item.detalhes = detalhes.value.split("\n").map((l) => l.trim()).filter(Boolean)));
      const nota = el("input", { placeholder: "Observação em itálico (opcional). Ex.: Um total de 14 criativos e 3 roteiros.", value: item.nota || "", "aria-label": "Observação do item", onInput: (e) => (item.nota = e.target.value) });
      return el("div", { class: "item-orcamento" },
        el("div", { class: "item-nome" }, nome, catalogo.some((s) => s.nome === item.nome) ? null : livre, detalhes, nota),
        el("label", { class: "item-num" }, el("span", {}, item.unidade && item.tipo !== "mensal" ? `Preço / ${item.unidade.toLowerCase()}` : "Preço"), num("preco", "Preço (R$)")),
        el("label", { class: "item-qtd" }, el("span", {}, "Qtd."), num("qtd", "Quantidade")),
        tipo,
        el("button", { class: "icone", "aria-label": "Remover item", onClick: () => { estado.itens.splice(i, 1); desenhar(); } }, "✕"));
    }));
    atualizarTotais();
  }
  desenhar();

  const montar = () => {
    const t = totaisOrcamento(estado);
    const itens = estado.itens.filter((i) => i.nome);
    return { ...estado, itens, valorMensal: t.mensal, valorUnico: t.unico, valor: t.unico || t.mensal, recorrente: t.mensal > 0 && !t.unico, descricao: estado.titulo || itens.map((i) => i.nome).join(" + ") };
  };
  const salvar = async () => {
    if (!estado.para.trim()) { avisar("Diga para quem é o orçamento.", "erro"); return null; }
    const v = montar();
    if (editando) { await atualizar("orcamentos", o.id, v); return { ...o, ...v }; }
    const ref = await criar("orcamentos", v);
    return { ...v, id: ref.id };
  };
  const fechar = abrirModal(editando ? `Orçamento · ${o.titulo || o.para}` : "Novo orçamento", el("div", {},
    el("div", { class: "form-grade" },
      campo("Para quem", para), campo("Cliente cadastrado", cliente),
      campo("Nome do projeto", entrada("titulo", { placeholder: "Ex.: Aniversário de 1 ano da marca" })), campo("Situação", status),
      campo("Data", entrada("data", { type: "date" })), campo("Validade (dias)", entrada("validade", { type: "number", min: "0" })),
      tabela ? campo("Tabela de preço (cidade)", tabela) : null,
      campo("Apresentação (abre a proposta)", entrada("apresentacao", { tag: "textarea", rows: 3, placeholder: "O que é o projeto e o que a Hyper vai fazer." }), ""),
      campo("Sobre a proposta", entrada("sobre", { tag: "textarea", rows: 2, placeholder: "O que está incluído e o que já faz parte do mensal (opcional)." }), "")),
    el("h3", { class: "form-secao" }, "Escopo e investimento"),
    lista,
    el("div", { class: "acoes-esquerda" }, el("button", { class: "secundario mini", onClick: () => { estado.itens.push(itemDe(catalogo[0], 1, estado.tabela)); desenhar(); } }, "+ Item"),
      el("a", { class: "link", href: "#/financeiro/configurar", onClick: () => fechar() }, "Editar a tabela de preços")),
    el("div", { class: "form-grade" },
      campo("Desconto sobre a tabela (%)", entrada("desconto", { type: "number", min: "0", max: "100", step: "0.5" })),
      campo("Parcelas", entrada("parcelas", { type: "number", min: "1", max: "12" })),
      campo("Desconto à vista (%)", entrada("descontoAvista", { type: "number", min: "0", max: "100", step: "0.5" })),
      campo("Condições de pagamento (vazio = automático)", condicoes, "")),
    totais,
    campo("Organização do projeto (opcional)", entrada("organizacao", { tag: "textarea", rows: 2, placeholder: "Cronograma, o que o cliente precisa enviar, prazos…" }), ""),
    el("div", { class: "acoes" },
      el("button", { class: "secundario", onClick: async () => { if (await salvar()) { fechar(); avisar("Orçamento salvo."); } } }, "Salvar"),
      el("button", { class: "secundario", onClick: async () => { const s = await salvar(); if (s) baixarWord(await documentoOrcamento(s), nomeArquivo(`orcamento ${s.titulo || ""} ${s.para}`)); } }, "⬇ Word"),
      editando ? el("button", { class: "secundario", onClick: async () => { const s = await salvar(); if (s) { fechar(); await contratoDoOrcamento(s); } } }, "📄 Gerar contrato") : null,
      el("button", { class: "confirmar", onClick: async () => {
        if (!estado.para.trim()) { avisar("Diga para quem é o orçamento.", "erro"); return; }
        const pdf = abrirParaPDF(salvar().then((s) => documentoOrcamento(s)));
        fechar();
        if (!(await pdf)) avisar("Permita pop-ups para este site para gerar o PDF.", "erro");
        else avisar("Orçamento salvo.");
      } }, "Salvar e baixar PDF"))), { largo: true });
}

function itemDe(s, qtd = 1, tabela = "") {
  return s ? { nome: s.nome, detalhes: [...entregasDe(s)], nota: "", preco: s.sobConsulta ? 0 : precoNa(s, tabela), qtd, tipo: s.tipo || "mensal", unidade: s.unidade || "" }
    : { nome: "", detalhes: [], nota: "", preco: 0, qtd, tipo: "unico" };
}

/** Orçamento aprovado → contrato. Se ainda não é cliente, cria o cliente antes. */
async function contratoDoOrcamento(o) {
  let clienteId = o.clienteId;
  if (!clienteId) {
    if (!(await confirmar(`${o.para} ainda não é cliente. Criar o cliente e gerar o contrato?`))) return;
    clienteId = (await criar("clientes", { nome: o.para, ativo: true, servicos: [], paleta: ["#4E2CA3"], cor: "#4E2CA3" })).id;
    await atualizar("orcamentos", o.id, { clienteId, status: "aprovado" });
  }
  const t = totaisOrcamento(o);
  const nomes = servicosCatalogo().map((s) => s.nome);
  await abrirGeradorContrato(clienteId, { servicos: (o.itens || []).map((i) => i.nome).filter((n) => nomes.includes(n)), mensalidade: t.mensal || null, valorUnico: t.unico || null, desconto: Number(o.desconto) || 0 });
}

/* ---------------- Configurar (Financeiro) ---------------- */

export function abaConfigurar() {
  const cfg = configComercial();
  const salvar = async (valores, msg) => { await salvarComId("config", "comercial", valores); avisar(msg); };

  // Dados da Hyper
  const hyper = { nome: "", documento: "", cidade: "", foro: "", instagram: "", email: "", whatsapp: "", slogan: "", ...(cfg.contratada || {}) };
  const campoTexto = (obj, k, rotulo, dica, largura = "metade") => {
    const i = el("input", { value: obj[k] || "", placeholder: dica, onInput: (e) => (obj[k] = e.target.value) });
    return el("label", { class: `campo ${largura}` }, el("span", {}, rotulo), i);
  };
  const reservaEntrada = el("input", { type: "number", min: "0", max: "100", value: cfg.reserva ?? "" });

  // Serviços (agrupados por categoria; um preço por tabela/cidade)
  const servicos = (cfg.servicos?.length ? cfg.servicos : SERVICOS_PADRAO).map((s) => ({ ...s, precos: { ...(s.precos || {}) }, itens: [...(s.itens || [])] }));
  let tabelas = [...tabelasPreco()];
  const listaServicos = el("div", { class: "lista-config" });
  const busca = el("input", { type: "search", placeholder: "Buscar serviço…", "aria-label": "Buscar serviço", onInput: () => desenharServicos() });
  const precoTexto = (s) => s.sobConsulta ? "sob consulta"
    : tabelas.length ? tabelas.map((t) => `${t} ${s.precos?.[t] != null ? fmtMoeda(s.precos[t]) : "—"}`).join(" · ")
    : s.preco ? fmtMoeda(s.preco) : "sem preço";
  const porUnidade = (s) => s.tipo === "mensal" ? "/mês" : s.unidade ? ` / ${s.unidade.toLowerCase()}` : " (único)";
  const camposPreco = (s) => tabelas.length
    ? tabelas.map((t) => el("label", { class: "campo metade" }, el("span", {}, `Preço em ${t} (R$)`),
        el("input", { type: "number", step: "0.01", value: s.precos?.[t] ?? "", onInput: (e) => { s.precos[t] = e.target.value === "" ? undefined : Number(e.target.value) || 0; if (t === tabelas[0]) s.preco = Number(e.target.value) || 0; } })))
    : [el("label", { class: "campo metade" }, el("span", {}, "Preço (R$)"), el("input", { type: "number", step: "0.01", value: s.preco || "", onInput: (e) => (s.preco = Number(e.target.value) || 0) }))];
  const desenharServicos = () => {
    const q = busca.value.trim().toLowerCase();
    const grupos = {};
    servicos.forEach((s, i) => { if (!q || `${s.nome} ${s.categoria || ""}`.toLowerCase().includes(q)) (grupos[s.categoria || "Sem categoria"] ??= []).push([s, i]); });
    const ordem = Object.entries(grupos).sort(([a], [b]) => (a === "Sem categoria") - (b === "Sem categoria"));
    listaServicos.replaceChildren(...ordem.map(([cat, itens]) => el("div", { class: "grupo-config" },
      el("h3", {}, `${cat} (${itens.length})`),
      ...itens.map(([s, i]) => el("details", { class: "item-config" },
    el("summary", {}, el("strong", {}, s.nome || "Serviço novo"), el("span", { class: "subtitulo" }, ` · ${precoTexto(s)}${s.sobConsulta ? "" : porUnidade(s)}`)),
    el("div", { class: "form-grade" },
      campoTexto(s, "nome", "Nome", "Ex.: Gestão de tráfego pago", ""),
      campoTexto(s, "categoria", "Categoria", "Ex.: Design e criação gráfica"),
      campoTexto(s, "unidade", "Unidade", "Ex.: Conteúdo, Hora, Peça, Projeto"),
      ...camposPreco(s),
      el("label", { class: "campo campo-check" }, el("input", { type: "checkbox", checked: !!s.sobConsulta, onChange: (e) => (s.sobConsulta = e.target.checked) }), el("span", {}, "Sob consulta (sem preço fixo)")),
      el("label", { class: "campo metade" }, el("span", {}, "Cobrança"), el("select", { onChange: (e) => (s.tipo = e.target.value) },
        [["mensal", "Por mês"], ["unico", "Valor único (projeto)"]].map(([v, r]) => el("option", { value: v, selected: (s.tipo || "mensal") === v }, r)))),
      el("label", { class: "campo" }, el("span", {}, "Entregas na proposta (uma por linha)"),
        (() => { const a = el("textarea", { rows: 3 }); a.value = entregasDe(s).join("\n"); a.addEventListener("input", () => (s.entregas = a.value.split("\n").map((l) => l.trim()).filter(Boolean))); return a; })()),
      el("label", { class: "campo" }, el("span", {}, "Itens no contrato (um por linha)"),
        (() => { const a = el("textarea", { rows: 4 }); a.value = s.itens.join("\n"); a.addEventListener("input", () => (s.itens = a.value.split("\n").map((l) => l.trim()).filter(Boolean))); return a; })()),
      el("label", { class: "campo campo-check" }, el("input", { type: "checkbox", checked: !!s.trafego, onChange: (e) => (s.trafego = e.target.checked) }), el("span", {}, "É tráfego pago (inclui a cláusula da verba de anúncios)")),
      el("button", { class: "perigo-texto", onClick: () => { servicos.splice(i, 1); desenharServicos(); } }, "Remover serviço")))))));
  };
  desenharServicos();
  const salvarServicos = () => salvar({ servicos: servicos.filter((s) => s.nome.trim()).map((s) => ({ ...s, precos: Object.fromEntries(Object.entries(s.precos || {}).filter(([, v]) => v != null)) })), tabelas }, "Serviços salvos.");

  /** Colar a tabela inteira (de um documento ou planilha): atualiza preços dos que já existem e acrescenta os novos. */
  const colarTabela = () => {
    const texto = el("textarea", { rows: 10, id: "tabela-colada", placeholder: "Cole aqui a tabela (Serviço · Unidade · Itararé · Curitiba). O título que vem antes de cada tabela vira a categoria." });
    const previa = el("div", { class: "previa-briefing" });
    let lida = null;
    const tirarOutros = el("input", { type: "checkbox", id: "tirar-fora-da-tabela" });
    const foraDaTabela = () => servicos.filter((s) => !lida?.servicos.some((n) => n.nome.toLowerCase() === s.nome.toLowerCase()));
    const caixaTirar = el("label", { class: "campo campo-check", hidden: true }, tirarOutros, el("span", {}));
    const botao = el("button", { class: "confirmar", disabled: true, onClick: async () => {
      const base = tirarOutros.checked ? servicos.filter((s) => !foraDaTabela().includes(s)) : servicos;
      const r = juntarTabela(base, lida);
      servicos.splice(0, servicos.length, ...r.servicos.map((s) => ({ ...s, precos: { ...(s.precos || {}) }, itens: [...(s.itens || [])] })));
      tabelas = [...new Set([...tabelas, ...lida.tabelas])];
      await salvarServicos();
      fecharColar(); desenharServicos(); entradaTabelas.value = tabelas.join(", ");
      avisar(`Tabela aplicada: ${r.novos} serviço(s) novo(s), ${r.atualizados} atualizado(s).`);
    } }, "Aplicar e salvar");
    texto.addEventListener("input", () => {
      lida = lerTabelaColada(texto.value);
      botao.disabled = !lida.servicos.length;
      const fora = lida.servicos.length ? foraDaTabela() : [];
      caixaTirar.hidden = !fora.length;
      caixaTirar.lastChild.textContent = `Tirar os ${fora.length} serviço(s) que não estão nesta tabela: ${fora.map((s) => s.nome).join(", ")}`;
      const cats = [...new Set(lida.servicos.map((s) => s.categoria || "Sem categoria"))];
      const r = lida.servicos.length ? juntarTabela(servicos, lida) : null;
      previa.replaceChildren(...(lida.servicos.length ? [
        el("p", {}, el("strong", {}, `${lida.servicos.length} serviço(s)`), ` em ${cats.length} categoria(s)`, lida.tabelas.length ? `, com preços para ${lida.tabelas.join(" e ")}` : "", `: ${r.novos} novo(s) e ${r.atualizados} já existente(s), que terão preço, unidade e categoria atualizados (entregas e itens do contrato ficam).`),
        el("ul", { class: "lista-previa-briefing" }, cats.map((c) => el("li", {}, `${c}: ${lida.servicos.filter((s) => (s.categoria || "Sem categoria") === c).length}`))),
        lida.servicos.some((s) => s.sobConsulta) ? el("p", { class: "subtitulo" }, `Sob consulta: ${lida.servicos.filter((s) => s.sobConsulta).map((s) => s.nome).join(", ")}.`) : null
      ].filter(Boolean) : [el("p", { class: "subtitulo" }, texto.value.trim() ? "Não achei nenhuma tabela. A primeira linha de cada tabela precisa ser o cabeçalho (Serviço, Unidade e as cidades), com as colunas separadas por tabulação, como sai ao copiar de um documento ou planilha." : "")]));
    });
    const fecharColar = abrirModal("Colar tabela de preços", el("div", { class: "importar-briefing" },
      el("p", {}, "Copie a tabela do documento ou da planilha (pode ser tudo de uma vez, com os títulos e observações) e cole aqui. Serviços com o mesmo nome são atualizados; os outros continuam."),
      texto, previa, caixaTirar, el("div", { class: "acoes" }, el("button", { class: "secundario negar", onClick: () => fecharColar() }, "Cancelar"), botao)), { largo: true });
  };
  const entradaTabelas = el("input", { id: "tabelas-preco", value: tabelas.join(", "), placeholder: "Ex.: Itararé, Curitiba", onChange: (e) => {
    const novas = e.target.value.split(",").map((t) => t.trim()).filter(Boolean);
    for (const s of servicos) for (const t of novas) if (s.precos?.[t] == null && !tabelas.length && s.preco) s.precos[t] = s.preco;
    tabelas = novas; desenharServicos();
  } });

  // Despesas fixas
  const fixas = despesasFixas().map((f) => ({ ...f }));
  const listaFixas = el("div", { class: "lista-fixas" });
  const desenharFixas = () => listaFixas.replaceChildren(...fixas.map((f, i) => el("div", { class: "fixa" },
    el("input", { value: f.descricao || "", placeholder: "Descrição", "aria-label": "Descrição", onInput: (e) => (f.descricao = e.target.value) }),
    el("input", { type: "number", step: "0.01", value: f.valor ?? "", placeholder: "Valor", "aria-label": "Valor", onInput: (e) => (f.valor = Number(e.target.value) || 0) }),
    el("input", { type: "number", min: "1", max: "31", value: f.dia ?? "", placeholder: "Dia", "aria-label": "Dia do vencimento", onInput: (e) => (f.dia = Number(e.target.value) || 10) }),
    el("select", { "aria-label": "Categoria", onChange: (e) => (f.categoria = e.target.value) }, CATEGORIAS_FIN.despesa.map((c) => el("option", { value: c, selected: c === (f.categoria || "Ferramentas") }, c))),
    el("button", { class: "icone", "aria-label": "Remover", onClick: () => { fixas.splice(i, 1); desenharFixas(); } }, "✕"))));
  desenharFixas();

  // Modelo do contrato
  const modelo = el("textarea", { rows: 16, class: "previa-contrato" });
  modelo.value = cfg.modeloContrato || MODELO_CONTRATO;

  return [
    el("section", { class: "bloco" },
      el("h2", {}, "Dados da Hyper nos contratos e propostas"),
      el("div", { class: "form-grade" },
        campoTexto(hyper, "nome", "Nome / razão social (CONTRATADA)", "Seu nome completo ou razão social"),
        campoTexto(hyper, "documento", "Documento", "CNPJ 00.000.000/0001-00"),
        campoTexto(hyper, "cidade", "Cidade da assinatura", "Cidade/UF"),
        campoTexto(hyper, "foro", "Foro", "Cidade/UF"),
        campoTexto(hyper, "instagram", "Instagram (rodapé da proposta)", "@hyper.estrategiadigital"),
        campoTexto(hyper, "email", "E-mail (rodapé da proposta)", "contato@..."),
        campoTexto(hyper, "whatsapp", "WhatsApp (rodapé da proposta)", "+55 (15) 9 0000-0000"),
        campoTexto(hyper, "slogan", "Frase do rodapé", "Conteúdo e estratégia digital para pequenos e grandes negócios!"),
        el("label", { class: "campo metade" }, el("span", {}, "Reserva sobre as receitas (%)"), reservaEntrada)),
      el("p", { class: "subtitulo" }, "A reserva (ex.: 30% para impostos e caixa) aparece no Financeiro como \"livre após a reserva\"."),
      el("button", { onClick: () => salvar({ contratada: hyper, reserva: Number(reservaEntrada.value) || 0 }, "Dados salvos.") }, "Salvar")),
    el("section", { class: "bloco" },
      el("h2", {}, "Serviços e preços"),
      el("p", { class: "subtitulo" }, "Usados para montar orçamentos e contratos. O preço é só a sugestão: dá para mudar em cada orçamento. Com mais de uma tabela (ex.: uma por cidade), cada orçamento escolhe a sua."),
      el("div", { class: "form-grade" },
        el("label", { class: "campo" }, el("span", {}, "Tabelas de preço (separadas por vírgula; ex.: as cidades)"), entradaTabelas)),
      el("div", { class: "acoes-esquerda" }, busca, el("button", { class: "secundario mini", onClick: colarTabela }, "Colar tabela de preços")),
      listaServicos,
      el("div", { class: "acoes" },
        el("button", { class: "secundario mini", onClick: () => { servicos.push({ id: `s-${Date.now()}`, nome: "", categoria: "", unidade: "", tipo: "unico", preco: 0, precos: {}, descricao: "", itens: [] }); busca.value = ""; desenharServicos(); listaServicos.querySelector(".grupo-config:last-child details:last-child")?.setAttribute("open", ""); } }, "+ Serviço"),
        el("button", { onClick: salvarServicos }, "Salvar serviços"))),
    el("section", { class: "bloco" },
      el("h2", {}, `Despesas fixas (${fmtMoeda(fixas.reduce((s, f) => s + (Number(f.valor) || 0), 0))}/mês)`),
      el("p", { class: "subtitulo" }, "Entram sozinhas em Receitas e despesas todo mês, no dia indicado. Descrição · valor · dia · categoria."),
      listaFixas,
      el("div", { class: "acoes" },
        el("button", { class: "secundario mini", onClick: () => { fixas.push({ id: `f-${Date.now()}`, descricao: "", valor: 0, dia: 10, categoria: "Ferramentas" }); desenharFixas(); } }, "+ Despesa fixa"),
        el("button", { onClick: async () => {
          await salvar({ despesasFixas: fixas.filter((f) => f.descricao.trim()).map((f) => ({ ...f, id: f.id || `f-${nomeArquivo(f.descricao)}` })) }, "Despesas fixas salvas.");
          garantirMes(hojeISO().slice(0, 7)).catch(() => {});
        } }, "Salvar despesas"))),
    el("section", { class: "bloco" },
      el("h2", {}, "Modelo do contrato"),
      el("details", {}, el("summary", {}, "Editar o texto padrão"),
        el("p", { class: "subtitulo" }, "Campos trocados automaticamente: {{CONTRATANTE}}, {{DOC_CONTRATANTE}}, {{CONTRATADA}}, {{DOC_CONTRATADA}}, {{OBJETO}}, {{ITENS}}, {{INICIO}}, {{MESES}}, {{FIM}}, {{VALORES}}, {{VERBA}}, {{FORO}}, {{CIDADE}}, {{DATA}}, {{ASSINATURAS}}."),
        modelo,
        el("div", { class: "acoes" },
          el("button", { class: "secundario", onClick: async () => { if (await confirmar("Voltar ao texto padrão do contrato?")) { modelo.value = MODELO_CONTRATO; await salvar({ modeloContrato: "" }, "Modelo padrão restaurado."); } } }, "Voltar ao padrão"),
          el("button", { onClick: () => salvar({ modeloContrato: modelo.value === MODELO_CONTRATO ? "" : modelo.value }, "Modelo salvo.") }, "Salvar modelo"))))
  ];
}
