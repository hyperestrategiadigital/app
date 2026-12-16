// Contratos e orçamentos gerados pelo app (só administradores), e a aba Configurar do Financeiro:
// dados da Hyper, serviços e preços, despesas fixas, reserva, modelo do contrato e importação da planilha.
import { el, avisar, formulario, abrirModal, confirmar, fecharModais, hojeISO, fmtMoeda, normalizar, plural } from "../ui.js";
import { dados, porId, contrato, salvarComId, criar, atualizar, opcoesClientes } from "../db.js";
import { STATUS_ORCAMENTO, CATEGORIAS_FIN } from "../constantes.js";
import { tabelasPreco, precoNa, lerTabelaColada, juntarTabela, tipoPreco, ativo, tempoEquivalente, horaReferencia, pedidoMinimo } from "../comercial.js";
import { gerarLinkProposta } from "../propostas.js";
import { STATUS_CONTRATO, CONTRATO_ASSINADO, VERSAO_MODELO, areasDoContrato, textoPortfolio } from "../comercial.js";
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
  // Contrato assinado fica guardado como está: gerar de novo é um contrato novo (renovação ou aditivo)
  if (CONTRATO_ASSINADO.includes(k.status) && !base.novo) {
    const escolha = await escolherContratoAssinado(clienteId);
    if (escolha !== "novo") return;
  }
  if (!configComercial().contratada?.nome) avisar("Dica: preencha os dados da Hyper em Financeiro → Configurar para sair no contrato.", "erro");
  const nomes = servicosCatalogo().map((s) => s.nome);
  // Escopo detalhado: os itens do orçamento (quantidade, entregas, observação) vão para o contrato
  const itens = base.itens || salvo.itens || [];
  const areas = (v) => areasDoContrato([...(v.servicos || []).map((nome) => ({ nome })), ...itens.filter((i) => !servicoPorNome(i.nome))]);
  const temTrafego = (v) => areas(v).includes("trafego");
  const temUnico = (v) => (v.servicos || []).some((n) => servicoPorNome(n)?.tipo === "unico") || itens.some((i) => i.tipo === "unico" && i.terceiro !== "cliente");
  const promessa = formulario(`Contrato · ${c?.nome || ""}`, [
    { tipo: "secao", rotulo: "Contratante" },
    { nome: "contratante", rotulo: "Nome ou razão social", obrigatorio: true, largura: "metade", dica: "Como está no CNPJ ou no documento" },
    { nome: "documento", rotulo: "CNPJ ou CPF", largura: "metade", dica: "CNPJ 00.000.000/0001-00" },
    { nome: "endereco", rotulo: "Endereço (opcional)", largura: "metade", dica: "Rua, número, bairro, cidade/UF" },
    { nome: "representante", rotulo: "Representante legal (opcional)", largura: "metade", dica: "Nome e CPF de quem assina pela empresa" },
    { tipo: "secao", rotulo: "Serviços" },
    itens.length ? { tipo: "nota", rotulo: `O escopo detalhado vem do orçamento (${itens.length} ${itens.length === 1 ? "item" : "itens"}, com quantidades e entregas). Desmarcar um serviço tira ele do contrato.` } : null,
    { nome: "servicos", rotulo: "O que entra no contrato", tipo: "multi", opcoes: [...new Set([...nomes, ...itens.map((i) => i.nome).filter((n) => nomes.includes(n))])] },
    { tipo: "secao", rotulo: "Valores" },
    { nome: "desconto", rotulo: "Desconto sobre a tabela (%)", tipo: "number", largura: "metade", dica: "0" },
    { nome: "mensalidade", rotulo: "Valor mensal (R$)", tipo: "number", largura: "metade" },
    { nome: "pagamento", rotulo: "Pagamento", tipo: "select", opcoes: [["pos", "Pós-pago (paga o mês que passou)"], ["pre", "Pré-pago (paga antes)"], ["", "Não citar"]], largura: "metade" },
    { nome: "diaVencimento", rotulo: "Vencimento (dia)", tipo: "number", largura: "metade" },
    { nome: "vencimentoUtil", rotulo: "Contar em dias úteis (ex.: 5º dia útil)", tipo: "checkbox", largura: "metade" },
    { nome: "valorUnico", rotulo: "Valor do projeto único (R$)", tipo: "number", largura: "metade", mostrarSe: temUnico },
    { nome: "condicaoUnico", rotulo: "Como paga o projeto", largura: "metade", mostrarSe: temUnico, dica: "50% na aprovação e 50% na entrega" },
    { nome: "verba", rotulo: "Verba de anúncios prevista (opcional)", largura: "metade", dica: "Ex.: R$ 600,00 por mês", mostrarSe: temTrafego },
    { nome: "verbaPaga", rotulo: "Como a verba é paga", tipo: "select", largura: "metade", mostrarSe: temTrafego, opcoes: [["repasse", "Repassada à Hyper (até o dia 5)"], ["direto", "Direto na plataforma, pelo cliente"]] },
    { tipo: "secao", rotulo: "Prazo" },
    { nome: "inicio", rotulo: "Início", tipo: "date", largura: "metade" },
    { nome: "meses", rotulo: "Duração (meses)", tipo: "number", largura: "metade" },
    { nome: "data", rotulo: "Data da assinatura", tipo: "date", largura: "metade" },
    { tipo: "secao", rotulo: "Condições (Anexo I)" },
    { nome: "autorizaPortfolio", rotulo: "O cliente autoriza divulgar os trabalhos no portfólio", tipo: "checkbox" },
    { nome: "condicoesEspeciais", rotulo: "Condições específicas desta negociação (opcional)", tipo: "textarea", dica: "Uma por linha. Ex.: Primeiro mês com 50% de desconto." }
  ].filter(Boolean), {
    contratante: salvo.contratante || "", documento: salvo.documento || "", endereco: salvo.endereco || "", representante: salvo.representante || "",
    servicos: base.servicos || salvo.servicos || sugerirServicos(c),
    mensalidade: base.mensalidade ?? k.mensalidade ?? null, valorUnico: base.valorUnico ?? salvo.valorUnico ?? null,
    condicaoUnico: salvo.condicaoUnico || "50% na aprovação e 50% na entrega",
    pagamento: k.pagamento ?? "pos", diaVencimento: k.diaVencimento || 5, vencimentoUtil: k.vencimentoUtil ?? !k.diaVencimento,
    verba: salvo.verba || k.verbaAnuncios || "", verbaPaga: salvo.verbaPaga || "repasse",
    inicio: salvo.inicio || proximoMes(), meses: salvo.meses || 12, data: hojeISO(),
    desconto: base.desconto ?? salvo.desconto ?? 0,
    autorizaPortfolio: base.autorizaPortfolio ?? salvo.autorizaPortfolio ?? false, condicoesEspeciais: salvo.condicoesEspeciais || ""
  }, { rotuloSalvar: "Ver contrato", largo: true });
  ligarPrecos([...document.querySelectorAll(".modal form")].pop(), { preencher: base.mensalidade == null && base.valorUnico == null && !k.mensalidade });
  const v = await promessa;
  if (!v) return;
  if (!v.servicos.length && !itens.some((i) => !servicoPorNome(i.nome))) { avisar("Marque pelo menos um serviço.", "erro"); return abrirGeradorContrato(clienteId, { ...base, novo: true }); }
  // Guarda o que foi usado: o próximo contrato do cliente já vem preenchido, e a mensalidade alimenta o Financeiro
  const { data, ...guardar } = v;
  const extras = { itens, descontoOrcamento: base.descontoOrcamento ?? salvo.descontoOrcamento ?? 0, acrescimo: base.acrescimo ?? salvo.acrescimo ?? 0, orcamentoId: base.orcamentoId || salvo.orcamentoId || "", versaoModelo: configComercial().modeloContrato ? "personalizado" : VERSAO_MODELO };
  const texto = textoContrato({ ...v, ...extras, data: data || hojeISO() });
  await salvarComId("contratos", clienteId, {
    clienteId, dadosContrato: { ...guardar, ...extras, geradoEm: Date.now() },
    ...(Number(v.mensalidade) > 0 ? { mensalidade: Number(v.mensalidade) } : {}),
    diaVencimento: Number(v.diaVencimento) || 5, vencimentoUtil: !!v.vencimentoUtil, pagamento: v.pagamento, verbaAnuncios: v.verba || "",
    // Texto gerado: rascunho até ser marcado como assinado (aí vira cópia guardada que não muda)
    status: CONTRATO_ASSINADO.includes(k.status) || !k.status ? "gerado" : k.status,
    rascunho: { texto, versao: extras.versaoModelo, em: Date.now() }
  });
  previaContrato(`Contrato ${c?.nome || ""}`, texto, { clienteId });
}

/* ---------------- Situação do contrato e cópia assinada ---------------- */

/** Rótulo da situação do contrato. */
export const rotuloStatusContrato = (st) => STATUS_CONTRATO.find(([v]) => v === st)?.[1] || "";

/**
 * Muda a situação do contrato. Ao marcar como assinado, o texto gerado (com os ajustes feitos na prévia)
 * vira uma cópia guardada em `assinados`, que não muda mais, nem se o modelo padrão mudar.
 */
export async function mudarStatusContrato(clienteId, status) {
  const k = contrato(clienteId);
  const valores = { status, statusEm: Date.now() };
  if (status === "assinado" && !CONTRATO_ASSINADO.includes(k.status)) {
    if (!k.rascunho?.texto) { avisar("Gere o contrato antes de marcar como assinado.", "erro"); return false; }
    if (!(await confirmar("Guardar o texto atual como contrato assinado? Ele fica guardado assim, mesmo que o modelo mude depois."))) return false;
    const chave = `a${Date.now()}`;
    valores.assinados = { ...(k.assinados || {}), [chave]: { texto: k.rascunho.texto, versao: k.rascunho.versao || "", assinadoEm: hojeISO(), guardadoEm: Date.now(), orcamentoId: k.dadosContrato?.orcamentoId || "" } };
    valores.assinadoAtual = chave;
  }
  await salvarComId("contratos", clienteId, valores);
  avisar(`Contrato: ${rotuloStatusContrato(status).toLowerCase()}.`);
  return true;
}

/** Abre a cópia assinada (só leitura), com PDF e Word. */
export function verContratoAssinado(clienteId, chave) {
  const k = contrato(clienteId);
  const a = k.assinados?.[chave || k.assinadoAtual];
  if (!a) { avisar("Nenhum contrato assinado guardado.", "erro"); return; }
  const c = porId("clientes", clienteId);
  previaContrato(`Contrato ${c?.nome || ""} (assinado em ${a.assinadoEm.split("-").reverse().join("/")})`, a.texto, { soLeitura: true });
}

/** Contrato já assinado: ver o guardado ou gerar um novo (renovação ou aditivo). */
function escolherContratoAssinado(clienteId) {
  return new Promise((resolve) => {
    let escolha = null;
    const fechar = abrirModal("Contrato assinado", el("div", {},
      el("p", {}, "Este cliente já tem um contrato assinado, guardado como foi assinado. Gerar um novo (renovação ou aditivo) não muda o assinado."),
      el("div", { class: "acoes" },
        el("button", { class: "secundario", onClick: () => { escolha = "ver"; fechar(); verContratoAssinado(clienteId); } }, "Ver o assinado"),
        el("button", { class: "confirmar", onClick: () => { escolha = "novo"; fechar(); } }, "Gerar um novo"))),
    { aoFechar: () => resolve(escolha) });
  });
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

function previaContrato(titulo, texto, { clienteId, soLeitura } = {}) {
  const area = el("textarea", { class: "previa-contrato", rows: 22, "aria-label": "Texto do contrato", readOnly: !!soLeitura });
  area.value = texto;
  // Ajustes feitos aqui ficam no texto guardado (é ele que vira a cópia assinada)
  let guardado = texto;
  const guardar = async () => {
    if (soLeitura || !clienteId || area.value === guardado) return;
    guardado = area.value;
    await salvarComId("contratos", clienteId, { rascunho: { ...(contrato(clienteId).rascunho || {}), texto: area.value, em: Date.now() } });
  };
  const html = () => documentoContrato(titulo, area.value);
  abrirModal(titulo, el("div", {},
    el("p", { class: "subtitulo" }, soLeitura ? "Cópia guardada do contrato assinado. Não muda, mesmo que o modelo padrão mude." : "Confira e ajuste o texto aqui se precisar. Depois baixe em PDF (para enviar) ou em Word (para editar). Quando o cliente assinar, marque em Financeiro → Contratos."),
    area,
    el("div", { class: "acoes" },
      el("button", { class: "secundario", onClick: async () => { await guardar(); await navigator.clipboard.writeText(area.value).catch(() => {}); avisar("Texto copiado."); } }, "Copiar texto"),
      el("button", { class: "secundario", onClick: async () => { await guardar(); baixarWord(html(), nomeArquivo(titulo)); } }, "⬇ Word"),
      el("button", { class: "confirmar", onClick: async () => { const pdf = abrirParaPDF(html()); await guardar(); if (!(await pdf)) avisar("Permita pop-ups para este site para gerar o PDF.", "erro"); } }, "⬇ PDF"))),
  { largo: true, aoFechar: () => guardar() });
}

/* ---------------- Orçamento ---------------- */

export function abrirOrcamentoNovo(o = {}) {
  const editando = !!o.id;
  // Só os serviços ativos aparecem para escolher (os inativos continuam nos orçamentos antigos, que guardam os próprios valores)
  const catalogo = servicosCatalogo().filter(ativo);
  const estado = {
    para: o.para || "", clienteId: o.clienteId || "", titulo: o.titulo || "", data: o.data || hojeISO(), validade: o.validade ?? 15,
    desconto: o.desconto ?? 0, acrescimo: o.acrescimo ?? 0, recorrente: o.recorrente ?? false, motivoAcrescimo: o.motivoAcrescimo ?? "urgência", status: o.status || "rascunho", apresentacao: o.apresentacao || "", sobre: o.sobre || "",
    autorizaPortfolio: !!o.autorizaPortfolio, organizacao: o.organizacao ?? o.observacoes ?? "", parcelas: o.parcelas ?? 1, descontoAvista: o.descontoAvista ?? 0, condicoes: o.condicoes || "",
    itens: (o.itens || []).map((i) => ({ ...i, detalhes: [...(i.detalhes || (i.descricao ? [i.descricao] : []))] })),
    tabela: o.tabela || tabelasPreco()[0] || ""
  };
  // Orçamento novo começa com um item; se ninguém mexer nele, a busca de serviço troca esse item em vez de somar
  let padraoIntocado = !estado.itens.length;
  if (!estado.itens.length) estado.itens.push(itemDe(catalogo[0], 1, estado.tabela, estado.recorrente));
  // Tabela de preço (ex.: a cidade): trocar refaz os preços dos itens que vêm da tabela
  const tabela = tabelasPreco().length ? el("select", { "aria-label": "Tabela de preço", onChange: (e) => {
    estado.tabela = e.target.value;
    for (const item of estado.itens) { const s = catalogo.find((x) => x.nome === item.nome); if (s && tipoPreco(s) !== "sob_orcamento") item.preco = precoNa(s, estado.tabela, item.variacao); }
    desenhar();
  } }, tabelasPreco().map((t) => el("option", { value: t, selected: t === estado.tabela }, t))) : null;
  // Serviços agrupados por categoria, com o preço da tabela escolhida
  const rotuloServico = (s) => `${s.nome} · ${tipoPreco(s) === "sob_orcamento" ? "sob orçamento" : precoNa(s, estado.tabela) ? `${tipoPreco(s) === "a_partir" ? "a partir de " : ""}${fmtMoeda(precoNa(s, estado.tabela))}${s.tipo === "mensal" ? "/mês" : s.unidade ? ` / ${s.unidade.toLowerCase()}` : ""}` : "sem preço"}`;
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
  const lista = el("div", { class: "itens-orcamento", onInput: () => (padraoIntocado = false), onChange: () => (padraoIntocado = false) });
  const totais = el("div", { class: "totais-orcamento" });
  const condicoes = entrada("condicoes", { tag: "textarea", rows: 2 });

  function atualizarTotais() {
    const t = totaisOrcamento(estado);
    totais.replaceChildren(...[
      t.unico ? el("strong", {}, `${fmtMoeda(t.unico)} no projeto`) : null,
      t.mensal ? el("strong", {}, `${fmtMoeda(t.mensal)}/mês`) : null,
      !t.mensal && !t.unico ? el("span", { class: "subtitulo" }, "Coloque os preços dos serviços.") : null,
      Number(estado.desconto) ? el("span", { class: "subtitulo" }, `com ${estado.desconto}% de desconto sobre a tabela`) : null,
      Number(estado.acrescimo) ? el("span", { class: "subtitulo" }, `com ${estado.acrescimo}% de acréscimo${estado.motivoAcrescimo ? ` (${estado.motivoAcrescimo})` : ""}`) : null,
      t.diretoCliente ? el("span", { class: "subtitulo" }, `+ ${fmtMoeda(t.diretoCliente)} pagos direto pelo cliente (fora do total)`) : null,
      pedidoMinimo() && !t.mensal && t.unico && t.unico < pedidoMinimo() ? el("span", { class: "faixa-aviso" }, `Abaixo do pedido mínimo avulso (${fmtMoeda(pedidoMinimo())}).`) : null,
      // Só para a equipe (não vai na proposta): custos e margem; sem custo cadastrado, não calcula
      (t.mensal || t.unico) ? el("span", { class: "resumo-interno" }, t.custo ? `Custos: ${fmtMoeda(t.custo)}` : "",
        t.margem != null ? ` · Margem estimada: ${fmtMoeda(t.margem)}` : " · Margem não calculada (faltam custos dos serviços)",
        horaReferencia() ? ` · ≈ ${tempoEquivalente(t.mensal + t.unico - t.custo)} de trabalho na hora de referência` : "") : null].filter(Boolean));
    condicoes.placeholder = textoPagamento(estado) || "Ex.: Pagamento em 2x ou 5% de desconto à vista";
  }
  function desenhar() {
    lista.replaceChildren(...estado.itens.map((item, i) => {
      const s = catalogo.find((x) => x.nome === item.nome);
      const nome = el("select", { "aria-label": "Serviço", onChange: (e) => {
        const n = catalogo.find((x) => x.nome === e.target.value);
        estado.itens[i] = n ? itemDe(n, item.qtd, estado.tabela, estado.recorrente) : { ...item, nome: "", detalhes: [], variacao: "", custo: 0 };
        desenhar();
      } }, [...opcoesServicos(item.nome),
        el("option", { value: "", selected: !s }, "Outro (escrever)")]);
      const livre = s ? null : el("input", { placeholder: "Nome do item (ex.: Produção de 2 vídeos)", value: item.nome, "aria-label": "Nome do item", onInput: (e) => (item.nome = e.target.value) });
      // Variações do mesmo serviço (período, plataforma, duração…): cada uma com o seu preço
      const variacao = s?.variacoes?.length ? el("select", { "aria-label": "Variação", onChange: (e) => { item.variacao = e.target.value; item.preco = precoNa(s, estado.tabela, item.variacao); desenhar(); } },
        [["", s.variacaoPadrao || "Padrão"], ...s.variacoes.map((v) => [v.nome, v.nome])].map(([v, r]) => el("option", { value: v, selected: v === (item.variacao || "") }, r))) : null;
      const num = (k, rotulo) => el("input", { type: "number", step: "0.01", min: "0", value: item[k] ?? "", "aria-label": rotulo, title: rotulo, onInput: (e) => { item[k] = Number(e.target.value) || 0; atualizarTotais(); } });
      // Cobrança: no projeto, por mês, repasse de terceiro (a Hyper contrata e repassa) ou pago direto pelo cliente (fica fora do total)
      const cobranca = el("select", { "aria-label": "Cobrança", onChange: (e) => {
        const v = e.target.value;
        item.terceiro = v === "terceiro" ? "hyper" : v === "direto" ? "cliente" : "";
        item.tipo = v === "mensal" ? "mensal" : "unico";
        atualizarTotais();
      } }, [["unico", "no projeto"], ["mensal", "por mês"], ["terceiro", "repasse de terceiro"], ["direto", "pago direto pelo cliente"]]
        .map(([v, r]) => el("option", { value: v, selected: v === (item.terceiro === "hyper" ? "terceiro" : item.terceiro === "cliente" ? "direto" : item.tipo || "mensal") }, r)));
      // Um campo só: cada linha é uma entrega; a linha que começa com "Obs:" vira a observação em itálico
      const texto = el("textarea", { rows: 2, placeholder: "Entregas, uma por linha. Para a observação em itálico, comece a linha com Obs: (ex.: Obs: Um total de 14 criativos e 3 roteiros.)", "aria-label": "Entregas e observações" });
      texto.value = [...(item.detalhes || []), item.nota ? `Obs: ${item.nota}` : ""].filter(Boolean).join("\n");
      const ajustarAltura = () => (texto.rows = Math.min(10, Math.max(2, texto.value.split("\n").length)));
      ajustarAltura();
      texto.addEventListener("input", () => {
        ajustarAltura();
        const linhas = texto.value.split("\n").map((l) => l.trim()).filter(Boolean);
        item.nota = linhas.filter((l) => /^obs\s*:/i.test(l)).map((l) => l.replace(/^obs\s*:\s*/i, "")).join(" ");
        item.detalhes = linhas.filter((l) => !/^obs\s*:/i.test(l));
      });
      const precoRotulo = item.aPartir ? "A partir de" : item.unidade && item.tipo !== "mensal" ? `Preço / ${item.unidade.toLowerCase()}` : "Preço";
      return el("div", { class: "item-orcamento" },
        el("div", { class: "item-linha" },
          el("div", { class: "item-servico" }, nome, variacao, livre),
          el("label", { class: "item-num" }, el("span", {}, precoRotulo), num("preco", "Preço (R$)")),
          el("label", { class: "item-qtd" }, el("span", {}, "Qtd."), num("qtd", "Quantidade")),
          el("label", { class: "item-cobranca" }, el("span", {}, "Cobrança"), cobranca),
          el("button", { class: "icone", "aria-label": "Remover item", onClick: () => { estado.itens.splice(i, 1); desenhar(); } }, "✕")),
        texto);
    }));
    atualizarTotais();
  }
  desenhar();

  // Busca para adicionar: digita parte do nome e escolhe (mais rápido que rolar a lista do catálogo)
  const buscaServico = el("input", { type: "search", list: "lista-servicos-orcamento", class: "busca-servico", placeholder: "Adicionar serviço: digite para buscar…", "aria-label": "Adicionar serviço",
    onChange: (e) => {
      const s = catalogo.find((x) => x.nome === e.target.value);
      if (!s) return;
      // Troca o item vazio do começo (orçamento novo) ou acrescenta no fim
      if (padraoIntocado && estado.itens.length === 1) estado.itens[0] = itemDe(s, 1, estado.tabela, estado.recorrente); else estado.itens.push(itemDe(s, 1, estado.tabela, estado.recorrente));
      e.target.value = "";
      padraoIntocado = false;
      desenhar();
    } });
  const montar = () => {
    const t = totaisOrcamento(estado);
    const itens = estado.itens.filter((i) => i.nome);
    // Enviado: guarda quando, para o lembrete de retorno em Pendências
    const envio = estado.status === "enviado" && !o.enviadoEm ? { enviadoEm: Date.now() } : {};
    return { ...estado, ...envio, itens, valorMensal: t.mensal, valorUnico: t.unico, valor: t.unico || t.mensal, recorrente: t.mensal > 0 && !t.unico, descricao: estado.titulo || itens.map((i) => i.nome).join(" + ") };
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
      tabela ? campo("Tabela de preço", tabela) : null,
      campo("Tipo de proposta", el("select", { "aria-label": "Tipo de proposta", onChange: (e) => { estado.recorrente = e.target.value === "mensal"; } },
        [["pontual", "Projeto pontual"], ["mensal", "Mensal (recorrente): itens novos vêm por mês"]].map(([v, r]) => el("option", { value: v, selected: (estado.recorrente ? "mensal" : "pontual") === v }, r)))),
      campo("Apresentação (abre a proposta)", entrada("apresentacao", { tag: "textarea", rows: 3, placeholder: "O que é o projeto e o que a Hyper vai fazer." }), ""),
      campo("Sobre a proposta", entrada("sobre", { tag: "textarea", rows: 2, placeholder: "O que está incluído e o que já faz parte do mensal (opcional)." }), "")),
    el("h3", { class: "form-secao" }, "Escopo e investimento"),
    lista,
    el("div", { class: "acoes-esquerda" }, buscaServico, el("datalist", { id: "lista-servicos-orcamento" }, catalogo.map((s) => el("option", { value: s.nome, label: `${s.categoria ? `${s.categoria} · ` : ""}${rotuloServico(s).split(" · ").slice(1).join(" · ")}` }))),
      el("button", { class: "secundario mini", onClick: () => { estado.itens.push(itemDe(catalogo[0], 1, estado.tabela, estado.recorrente)); desenhar(); } }, "+ Item"),
      el("a", { class: "link", href: "#/financeiro/configurar", onClick: () => fechar() }, "Editar a tabela de preços")),
    el("div", { class: "form-grade" },
      campo("Desconto sobre a tabela (%)", entrada("desconto", { type: "number", min: "0", max: "100", step: "0.5" })),
      campo("Acréscimo (%)", entrada("acrescimo", { type: "number", min: "0", max: "200", step: "1", placeholder: "Ex.: 30 para urgência" })),
      campo("Motivo do acréscimo", entrada("motivoAcrescimo", { placeholder: "urgência" })),
      campo("Parcelas", entrada("parcelas", { type: "number", min: "1", max: "12" })),
      campo("Desconto à vista (%)", entrada("descontoAvista", { type: "number", min: "0", max: "100", step: "0.5" })),
      campo("Condições de pagamento (vazio = automático)", condicoes, "")),
    totais,
    campo("Organização do projeto (opcional)", entrada("organizacao", { tag: "textarea", rows: 2, placeholder: "Cronograma, o que o cliente precisa enviar, prazos…" }), ""),
    el("label", { class: "campo campo-check", title: textoPortfolio() }, el("input", { type: "checkbox", checked: estado.autorizaPortfolio, onChange: (e) => (estado.autorizaPortfolio = e.target.checked) }),
      el("span", {}, "Pedir autorização para divulgar no portfólio (entra na proposta e no contrato)")),
    el("div", { class: "acoes" },
      el("button", { class: "secundario", onClick: async () => { if (await salvar()) { fechar(); avisar("Orçamento salvo."); } } }, "Salvar"),
      el("button", { class: "secundario", onClick: async () => { const s = await salvar(); if (s) baixarWord(await documentoOrcamento(s), nomeArquivo(`orcamento ${s.titulo || ""} ${s.para}`)); } }, "⬇ Word"),
      el("button", { class: "secundario", title: "Link para o cliente ler a proposta e aceitar ou pedir ajuste", onClick: async () => { const s = await salvar(); if (s) { fechar(); await gerarLinkProposta(s); } } }, "🔗 Link para o cliente"),
      editando ? el("button", { class: "secundario", title: "Cria uma cópia deste orçamento para ajustar", onClick: async () => { const s = await salvar(); if (s) { fechar(); await duplicarOrcamento(s); } } }, "⧉ Duplicar") : null,
      editando ? el("button", { class: "secundario", title: "Guarda como modelo para começar outros orçamentos a partir dele", onClick: async () => { const s = await salvar(); if (s) { fechar(); await salvarComoModelo(s); } } }, "☆ Salvar como modelo") : null,
      editando ? el("button", { class: "secundario", onClick: async () => { const s = await salvar(); if (s) { fechar(); await contratoDoOrcamento(s); } } }, "📄 Gerar contrato") : null,
      el("button", { class: "confirmar", onClick: async () => {
        if (!estado.para.trim()) { avisar("Diga para quem é o orçamento.", "erro"); return; }
        const pdf = abrirParaPDF(salvar().then((s) => documentoOrcamento(s)));
        fechar();
        if (!(await pdf)) avisar("Permita pop-ups para este site para gerar o PDF.", "erro");
        else avisar("Orçamento salvo.");
      } }, "Salvar e baixar PDF"))), { largo: true, protege: true });
}

/** Duplica o orçamento (rascunho com data de hoje) e abre a cópia para ajustar. */
export async function duplicarOrcamento(o, { deModelo = false } = {}) {
  // A cópia não leva o que é do envio e da resposta (link, aceite, lembrete)
  const { id, criadoEm, atualizadoEm, propostaToken, enviadoEm, respostaProposta, aceitoEm, aceitoPor, lembrarEm, modelo, ...resto } = o;
  const copia = { ...resto, modelo: false, titulo: deModelo ? o.titulo || "" : `${o.titulo || o.descricao || o.para} (cópia)`, status: "rascunho", data: hojeISO(),
    ...(deModelo ? { para: "", clienteId: "" } : {}),
    itens: (o.itens || []).map((i) => ({ ...i, detalhes: [...(i.detalhes || [])] })) };
  const ref = await criar("orcamentos", copia);
  avisar(deModelo ? "Orçamento criado a partir do modelo. Preencha para quem é e ajuste." : "Orçamento duplicado. Ajuste o que mudar e salve.");
  abrirOrcamentoNovo({ ...copia, id: ref.id });
}

/** Modelo de orçamento (ex.: um pacote): fica separado da lista e serve de ponto de partida. */
export async function salvarComoModelo(o) {
  const { id, criadoEm, atualizadoEm, propostaToken, enviadoEm, respostaProposta, aceitoEm, aceitoPor, lembrarEm, ...resto } = o;
  await criar("orcamentos", { ...resto, modelo: true, status: "rascunho", para: o.titulo || o.para, clienteId: "",
    itens: (o.itens || []).map((i) => ({ ...i, detalhes: [...(i.detalhes || [])] })) });
  avisar("Modelo salvo. Ele fica em Orçamentos → Modelos.");
}

function itemDe(s, qtd = 1, tabela = "", recorrente = false) {
  return s ? { nome: s.nome, detalhes: [...entregasDe(s)], nota: "", preco: tipoPreco(s) === "sob_orcamento" ? 0 : precoNa(s, tabela), qtd,
    tipo: recorrente && !s.terceiro && !/projeto|perfil|campanha/i.test(s.unidade || "") ? "mensal" : s.tipo || "mensal", unidade: s.unidade || "",
    variacao: "", aPartir: tipoPreco(s) === "a_partir", custo: Number(s.custoEstimado) || 0, terceiro: s.terceiro ? "hyper" : "" }
    : { nome: "", detalhes: [], nota: "", preco: 0, qtd, tipo: "unico" };
}

/** Orçamento aprovado → contrato. Se ainda não é cliente, cria o cliente antes. */
export async function contratoDoOrcamento(o) {
  let clienteId = o.clienteId;
  if (!clienteId) {
    if (!(await confirmar(`${o.para} ainda não é cliente. Criar o cliente e gerar o contrato?`))) return;
    clienteId = (await criar("clientes", { nome: o.para, ativo: true, servicos: [], paleta: ["#4E2CA3"], cor: "#4E2CA3" })).id;
    await atualizar("orcamentos", o.id, { clienteId, status: "aprovado" });
  }
  const t = totaisOrcamento(o);
  const nomes = servicosCatalogo().map((s) => s.nome);
  await abrirGeradorContrato(clienteId, {
    servicos: (o.itens || []).map((i) => i.nome).filter((n) => nomes.includes(n)), mensalidade: t.mensal || null, valorUnico: t.unico || null,
    desconto: Number(o.desconto) || 0, descontoOrcamento: Number(o.desconto) || 0, acrescimo: Number(o.acrescimo) || 0,
    itens: (o.itens || []).filter((i) => i.nome).map(({ nome, variacao, qtd, preco, tipo, unidade, detalhes, nota, aPartir, terceiro }) =>
      ({ nome, variacao: variacao || "", qtd: Number(qtd) || 1, preco: Number(preco) || 0, tipo: tipo || "mensal", unidade: unidade || "", detalhes: detalhes || [], nota: nota || "", aPartir: !!aPartir, terceiro: terceiro || "" })),
    autorizaPortfolio: !!o.autorizaPortfolio, orcamentoId: o.id || "", novo: true
  });
}

/* ---------------- Configurar (Financeiro) ---------------- */

/** Edição dos serviços ainda não salva (sobrevive ao redesenho da tela). */
let edicaoServicos = null;
const dadosServicos = (servicos, tabelas, hora) => ({
  servicos: servicos.filter((s) => s.nome.trim()).map((s) => ({ ...s, precos: Object.fromEntries(Object.entries(s.precos || {}).filter(([, v]) => v != null)) })),
  tabelas, horaReferencia: Number(hora) || 0
});
// Saiu da tela sem salvar: salva sozinho (nada se perde); fechar a aba pede confirmação do navegador
addEventListener("hashchange", () => {
  if (!edicaoServicos || location.hash.includes("configurar")) return;
  const e = edicaoServicos;
  edicaoServicos = null;
  salvarComId("config", "comercial", dadosServicos(e.servicos, e.tabelas, e.hora)).then(() => avisar("Alterações nos serviços salvas ao sair.")).catch(() => avisar("Não deu para salvar os serviços. Volte em Configurar e salve.", "erro"));
});
addEventListener("beforeunload", (e) => { if (edicaoServicos) { e.preventDefault(); e.returnValue = ""; } });

export function abaConfigurar() {
  const cfg = configComercial();
  const salvar = async (valores, msg) => { await salvarComId("config", "comercial", valores); avisar(msg); };

  // Dados da Hyper
  const hyper = { nome: "", documento: "", endereco: "", representante: "", cidade: "", foro: "", instagram: "", email: "", whatsapp: "", slogan: "", ...(cfg.contratada || {}) };
  const condicoesGerais = el("textarea", { id: "condicoes-gerais", rows: 5, placeholder: "Uma por linha. Ex.: Até duas rodadas de alteração dentro do briefing aprovado." });
  condicoesGerais.value = cfg.condicoesGerais || "";
  const pedidoMin = el("input", { id: "pedido-minimo", type: "number", min: "0", step: "1", value: cfg.pedidoMinimo ?? "", placeholder: "Ex.: 150" });
  const campoTexto = (obj, k, rotulo, dica, largura = "metade") => {
    const i = el("input", { value: obj[k] || "", placeholder: dica, onInput: (e) => (obj[k] = e.target.value) });
    return el("label", { class: `campo ${largura}` }, el("span", {}, rotulo), i);
  };
  const reservaEntrada = el("input", { type: "number", min: "0", max: "100", value: cfg.reserva ?? "" });

  // Serviços (agrupados por categoria; um preço por tabela/cidade)
  // Com alterações ainda não salvas, a tela redesenhada (dados mudaram) continua com elas
  const servicos = edicaoServicos?.servicos || (cfg.servicos?.length ? cfg.servicos : SERVICOS_PADRAO).map((s) => ({ ...s, precos: { ...(s.precos || {}) }, itens: [...(s.itens || [])], variacoes: (s.variacoes || []).map((v) => ({ ...v, precos: { ...(v.precos || {}) } })) }));
  let hora = edicaoServicos ? edicaoServicos.hora : cfg.horaReferencia ?? "";
  let tabelas = edicaoServicos ? [...edicaoServicos.tabelas] : [...tabelasPreco()];
  const avisoNaoSalvo = el("div", { class: "faixa-aviso aviso-nao-salvo", hidden: !edicaoServicos, role: "status" },
    el("span", {}, "Alterações nos serviços ainda não salvas. Se sair desta tela, elas são salvas sozinhas."),
    el("button", { class: "mini", onClick: () => salvarServicos() }, "Salvar agora"));
  const marcarSujo = (e) => {
    if (e?.target === busca) return;
    edicaoServicos = { servicos, get tabelas() { return tabelas; }, get hora() { return hora; } };
    avisoNaoSalvo.hidden = false;
  };
  const listaServicos = el("div", { class: "lista-config" });
  const busca = el("input", { type: "search", placeholder: "Buscar serviço…", "aria-label": "Buscar serviço", onInput: () => desenharServicos() });
  const precoTexto = (s) => tipoPreco(s) === "sob_orcamento" ? "sob orçamento"
    : (tipoPreco(s) === "a_partir" ? "a partir de " : "") + (tabelas.length ? tabelas.map((t) => `${t} ${s.precos?.[t] != null ? fmtMoeda(s.precos[t]) : "—"}`).join(" · ")
    : s.preco ? fmtMoeda(s.preco) : "sem preço");
  // Variações (uma por linha): "Trimestral | 850 | 1150" (preços na ordem das tabelas)
  const textoVariacoes = (s) => (s.variacoes || []).map((v) => [v.nome, ...(tabelas.length ? tabelas.map((t) => v.precos?.[t] ?? "") : [v.preco ?? ""])].join(" | ")).join("\n");
  const lerVariacoes = (texto) => texto.split("\n").map((l) => l.split("|").map((c) => c.trim())).filter((c) => c[0]).map(([nome, ...precos]) => ({
    nome, precos: Object.fromEntries((tabelas.length ? tabelas : ["_"]).map((t, i) => [t, Number(String(precos[i] || "").replace(/\./g, "").replace(",", "."))]).filter(([, v]) => Number.isFinite(v) && v > 0)) }));
  const porUnidade = (s) => s.tipo === "mensal" ? "/mês" : s.unidade ? ` / ${s.unidade.toLowerCase()}` : " (único)";
  const camposPreco = (s) => tabelas.length
    ? tabelas.map((t) => el("label", { class: "campo metade" }, el("span", {}, `Preço em ${t} (R$)`),
        el("input", { type: "number", step: "0.01", value: s.precos?.[t] ?? "", onInput: (e) => { s.precos[t] = e.target.value === "" ? undefined : Number(e.target.value) || 0; if (t === tabelas[0]) s.preco = Number(e.target.value) || 0; } })))
    : [el("label", { class: "campo metade" }, el("span", {}, "Preço (R$)"), el("input", { type: "number", step: "0.01", value: s.preco || "", onInput: (e) => (s.preco = Number(e.target.value) || 0) }))];
  const desenharServicos = () => {
    const q = busca.value.trim().toLowerCase();
    const grupos = {};
    // Inativos ficam num grupo próprio, no fim (continuam nos orçamentos e contratos antigos, mas não aparecem para escolher)
    servicos.forEach((s, i) => { if (!q || `${s.nome} ${s.categoria || ""}`.toLowerCase().includes(q)) (grupos[ativo(s) ? s.categoria || "Sem categoria" : "Inativos"] ??= []).push([s, i]); });
    const peso = (c) => (c === "Inativos" ? 2 : c === "Sem categoria" ? 1 : 0);
    const ordem = Object.entries(grupos).sort(([a], [b]) => peso(a) - peso(b));
    // Inativos: recolhidos e com "Excluir" (orçamentos e contratos antigos guardam os próprios valores, não dependem do catálogo)
    const excluirInativos = async () => {
      const n = servicos.filter((s) => !ativo(s)).length;
      if (!(await confirmar(`Excluir os ${n} serviços inativos do catálogo? Orçamentos e contratos antigos não mudam.`))) return;
      servicos.splice(0, servicos.length, ...servicos.filter(ativo));
      await salvarServicos();
      desenharServicos();
    };
    listaServicos.replaceChildren(...ordem.map(([cat, itens]) => cat === "Inativos"
      ? el("details", { class: "grupo-config grupo-inativos" },
          el("summary", {}, el("strong", {}, `Inativos (${itens.length})`), el("span", { class: "subtitulo" }, " · não aparecem no orçamento")),
          el("div", { class: "acoes-esquerda" }, el("button", { class: "perigo mini", onClick: excluirInativos }, `Excluir os ${itens.length} inativos`)),
          ...itens.map(([s, i]) => cartaoServico(s, i)))
      : el("div", { class: "grupo-config" },
      el("h3", {}, `${cat} (${itens.length})`),
      ...itens.map(([s, i]) => cartaoServico(s, i)))));
  };
  const cartaoServico = (s, i) => el("details", { class: "item-config" },
    el("summary", {}, el("strong", {}, s.nome || "Serviço novo"), el("span", { class: "subtitulo" }, ` · ${precoTexto(s)}${tipoPreco(s) === "sob_orcamento" ? "" : porUnidade(s)}`),
      s.variacoes?.length ? el("span", { class: "etiqueta" }, `${s.variacoes.length + 1} variações`) : null,
      tempoEquivalente(s.preco) && tipoPreco(s) !== "sob_orcamento" ? el("span", { class: "subtitulo", title: "Tempo que esse preço paga na hora de referência" }, ` · ≈ ${tempoEquivalente(s.preco)}`) : null),
    el("div", { class: "form-grade" },
      campoTexto(s, "nome", "Nome", "Ex.: Gestão de tráfego pago", ""),
      campoTexto(s, "categoria", "Categoria", "Ex.: Design e criação gráfica"),
      campoTexto(s, "unidade", "Unidade", "Ex.: Conteúdo, Hora, Peça, Projeto"),
      ...camposPreco(s),
      el("label", { class: "campo metade" }, el("span", {}, "Tipo de preço"), el("select", { onChange: (e) => { s.tipoPreco = e.target.value; s.sobConsulta = e.target.value === "sob_orcamento"; } },
        [["fixo", "Fixo"], ["a_partir", "A partir de (valor inicial)"], ["sob_orcamento", "Sob orçamento (sem preço)"]].map(([v, r]) => el("option", { value: v, selected: tipoPreco(s) === v }, r)))),
      el("label", { class: "campo metade" }, el("span", {}, "Situação"), el("select", { onChange: (e) => (s.status = e.target.value) },
        [["ativo", "Ativo (aparece no orçamento)"], ["inativo", "Inativo (só no histórico)"]].map(([v, r]) => el("option", { value: v, selected: (s.status || "ativo") === v }, r)))),
      campoTexto(s, "variacaoPadrao", "Nome da variação padrão", "Ex.: Mensal, 1 hora (o preço acima)"),
      el("label", { class: "campo" }, el("span", {}, `Outras variações (uma por linha: nome | ${tabelas.length ? tabelas.join(" | ") : "preço"})`),
        (() => { const a = el("textarea", { rows: 3, placeholder: `Ex.: Trimestral | ${tabelas.length ? tabelas.map(() => "850").join(" | ") : "850"}` }); a.value = textoVariacoes(s); a.addEventListener("input", () => (s.variacoes = lerVariacoes(a.value))); return a; })()),
      el("label", { class: "campo metade" }, el("span", {}, "Cobrança"), el("select", { onChange: (e) => (s.tipo = e.target.value) },
        [["mensal", "Por mês"], ["unico", "Valor único (projeto)"]].map(([v, r]) => el("option", { value: v, selected: (s.tipo || "mensal") === v }, r)))),
      el("label", { class: "campo" }, el("span", {}, "Entregas na proposta (uma por linha)"),
        (() => { const a = el("textarea", { rows: 3 }); a.value = entregasDe(s).join("\n"); a.addEventListener("input", () => (s.entregas = a.value.split("\n").map((l) => l.trim()).filter(Boolean))); return a; })()),
      el("label", { class: "campo" }, el("span", {}, "Itens no contrato (um por linha)"),
        (() => { const a = el("textarea", { rows: 4 }); a.value = s.itens.join("\n"); a.addEventListener("input", () => (s.itens = a.value.split("\n").map((l) => l.trim()).filter(Boolean))); return a; })()),
      el("label", { class: "campo campo-check" }, el("input", { type: "checkbox", checked: !!s.trafego, onChange: (e) => (s.trafego = e.target.checked) }), el("span", {}, "É tráfego pago (inclui a cláusula da verba de anúncios)")),
      // Operação (interno: não vai na proposta). Sem custo cadastrado, a margem do orçamento fica "não calculada".
      el("details", { class: "campo operacao-servico" }, el("summary", {}, "Operação e custos (interno)"),
        el("div", { class: "form-grade" },
          el("label", { class: "campo metade" }, el("span", {}, "Tempo estimado (minutos)"), el("input", { type: "number", min: "0", value: s.tempoMin ?? "", onInput: (e) => (s.tempoMin = Number(e.target.value) || 0) })),
          el("label", { class: "campo metade" }, el("span", {}, "Quem executa"), el("select", { onChange: (e) => (s.execucao = e.target.value) },
            [["hyper", "Hyper"], ["terceiro", "Terceiro"], ["compartilhado", "Compartilhado"]].map(([v, r]) => el("option", { value: v, selected: (s.execucao || "hyper") === v }, r)))),
          el("label", { class: "campo metade" }, el("span", {}, "Custo estimado por unidade (R$)"), el("input", { type: "number", step: "0.01", min: "0", value: s.custoEstimado ?? "", onInput: (e) => (s.custoEstimado = Number(e.target.value) || 0) })),
          el("label", { class: "campo metade" }, el("span", {}, "Rodadas de alteração inclusas"), el("input", { type: "number", min: "0", value: s.rodadas ?? "", onInput: (e) => (s.rodadas = Number(e.target.value) || 0) })),
          el("label", { class: "campo campo-check" }, el("input", { type: "checkbox", checked: !!s.terceiro, onChange: (e) => (s.terceiro = e.target.checked) }), el("span", {}, "É custo de terceiro (ex.: cachê de influenciador): entra no orçamento como repasse")),
          el("label", { class: "campo" }, el("span", {}, "Observações internas"), (() => { const a = el("textarea", { rows: 2 }); a.value = s.obsInterna || ""; a.addEventListener("input", () => (s.obsInterna = a.value)); return a; })()))),
      el("button", { class: "perigo-texto", onClick: () => { servicos.splice(i, 1); desenharServicos(); } }, "Remover serviço")));
  desenharServicos();
  const salvarServicos = async () => {
    edicaoServicos = null;
    avisoNaoSalvo.hidden = true;
    await salvar(dadosServicos(servicos, tabelas, hora), "Serviços salvos.");
  };

  /** Colar a tabela inteira (de um documento ou planilha): atualiza preços dos que já existem e acrescenta os novos. */
  const colarTabela = () => {
    const texto = el("textarea", { rows: 10, id: "tabela-colada", placeholder: "Cole aqui a tabela (Serviço · Unidade · Itararé · Curitiba). O título que vem antes de cada tabela vira a categoria." });
    const previa = el("div", { class: "previa-briefing" });
    let lida = null;
    const tirarOutros = el("input", { type: "checkbox", id: "tirar-fora-da-tabela" }); // inativa (não apaga): orçamentos e contratos antigos continuam
    const foraDaTabela = () => servicos.filter((s) => !lida?.servicos.some((n) => n.nome.toLowerCase() === s.nome.toLowerCase()));
    const caixaTirar = el("label", { class: "campo campo-check", hidden: true }, tirarOutros, el("span", {}));
    const botao = el("button", { class: "confirmar", disabled: true, onClick: async () => {
      const fora = foraDaTabela();
      const base = tirarOutros.checked ? servicos.map((s) => (fora.includes(s) ? { ...s, status: "inativo" } : s)) : servicos;
      const r = juntarTabela(base, lida);
      servicos.splice(0, servicos.length, ...r.servicos.map((s) => ({ ...s, precos: { ...(s.precos || {}) }, itens: [...(s.itens || [])] })));
      // A tabela colada é a referência oficial: as tabelas (ex.: Interior, Capital) passam a ser as dela
      if (lida.tabelas.length) tabelas = [...lida.tabelas];
      await salvarServicos();
      fecharColar(); desenharServicos(); entradaTabelas.value = tabelas.join(", ");
      avisar(`Tabela aplicada: ${plural(r.novos, "serviço novo", "serviços novos")}, ${plural(r.atualizados, "atualizado", "atualizados")}.`);
    } }, "Aplicar e salvar");
    texto.addEventListener("input", () => {
      lida = lerTabelaColada(texto.value);
      botao.disabled = !lida.servicos.length;
      const fora = lida.servicos.length ? foraDaTabela() : [];
      caixaTirar.hidden = !fora.length;
      caixaTirar.lastChild.textContent = `Inativar ${plural(fora.length, "serviço que não está", "serviços que não estão")} nesta tabela (sai do orçamento, mas não é apagado): ${fora.map((s) => s.nome).join(", ")}`;
      const cats = [...new Set(lida.servicos.map((s) => s.categoria || "Sem categoria"))];
      const r = lida.servicos.length ? juntarTabela(servicos, lida) : null;
      previa.replaceChildren(...(lida.servicos.length ? [
        el("p", {}, el("strong", {}, plural(lida.servicos.length, "serviço", "serviços")), ` em ${plural(cats.length, "categoria", "categorias")}`, lida.tabelas.length ? `, com preços para ${lida.tabelas.join(" e ")}` : "", `: ${plural(r.novos, "novo", "novos")} e ${r.atualizados} já existente(s), que terão preço, unidade e categoria atualizados (entregas e itens do contrato ficam).`),
        el("ul", { class: "lista-previa-briefing" }, cats.map((c) => el("li", {}, `${c}: ${lida.servicos.filter((s) => (s.categoria || "Sem categoria") === c).length}`))),
        lida.servicos.some((s) => s.sobConsulta) ? el("p", { class: "subtitulo" }, `Sob consulta: ${lida.servicos.filter((s) => s.sobConsulta).map((s) => s.nome).join(", ")}.`) : null
      ].filter(Boolean) : [el("p", { class: "subtitulo" }, texto.value.trim() ? "Não achei nenhuma tabela. A primeira linha de cada tabela precisa ser o cabeçalho (Serviço, Unidade e as cidades), com as colunas separadas por tabulação, como sai ao copiar de um documento ou planilha." : "")]));
    });
    const fecharColar = abrirModal("Colar tabela de preços", el("div", { class: "importar-briefing" },
      el("p", {}, "Copie a tabela do documento ou da planilha (pode ser tudo de uma vez, com os títulos e observações) e cole aqui. Serviços com o mesmo nome são atualizados; os outros continuam."),
      texto, previa, caixaTirar, el("div", { class: "acoes" }, el("button", { class: "secundario negar", onClick: () => fecharColar() }, "Cancelar"), botao)), { largo: true, protege: true });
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
        campoTexto(hyper, "endereco", "Endereço (contrato)", "Rua, número, bairro, cidade/UF"),
        campoTexto(hyper, "representante", "Representante legal (contrato)", "Nome e CPF de quem assina"),
        campoTexto(hyper, "cidade", "Cidade da assinatura", "Cidade/UF"),
        campoTexto(hyper, "foro", "Foro", "Cidade/UF"),
        campoTexto(hyper, "instagram", "Instagram (rodapé da proposta)", "@seja.hyper"),
        campoTexto(hyper, "email", "E-mail (rodapé da proposta)", "contato@..."),
        campoTexto(hyper, "whatsapp", "WhatsApp (rodapé da proposta)", "+55 (15) 9 0000-0000"),
        campoTexto(hyper, "slogan", "Frase do rodapé", "Conteúdo e estratégia digital para pequenos e grandes negócios!"),
        el("label", { class: "campo metade" }, el("span", {}, "Reserva sobre as receitas (%)"), reservaEntrada)),
      el("p", { class: "subtitulo" }, "A reserva (ex.: 30% para impostos e caixa) aparece no Financeiro como \"livre após a reserva\"."),
      el("h3", { class: "form-secao" }, "Regras comerciais"),
      el("div", { class: "form-grade" },
        el("label", { class: "campo" }, el("span", {}, "Condições gerais (vão no fim de toda proposta, uma por linha)"), condicoesGerais),
        el("label", { class: "campo metade" }, el("span", {}, "Pedido mínimo avulso (R$)"), pedidoMin),
        el("p", { class: "subtitulo campo" }, "O orçamento só de serviços pontuais abaixo do pedido mínimo mostra um aviso (não impede).")),
      el("button", { onClick: () => salvar({ contratada: hyper, reserva: Number(reservaEntrada.value) || 0, condicoesGerais: condicoesGerais.value.trim(), pedidoMinimo: Number(pedidoMin.value) || 0 }, "Dados salvos.") }, "Salvar")),
    el("section", { class: "bloco", onInput: marcarSujo, onChange: marcarSujo, onClick: (e) => { if (e.target.closest("button.perigo-texto, .acoes button.secundario")) marcarSujo(); } },
      el("h2", {}, "Serviços e preços"),
      el("p", { class: "subtitulo" }, "Usados para montar orçamentos e contratos. O preço é só a sugestão: dá para mudar em cada orçamento. Com mais de uma tabela (ex.: uma por cidade), cada orçamento escolhe a sua."),
      el("div", { class: "form-grade" },
        el("label", { class: "campo" }, el("span", {}, "Tabelas de preço (separadas por vírgula; ex.: Interior, Capital)"), entradaTabelas),
        el("label", { class: "campo metade" }, el("span", {}, "Hora de referência (R$)"), el("input", { id: "hora-referencia", type: "number", min: "0", step: "1", value: hora, placeholder: "Ex.: 120",
          onInput: (e) => (hora = e.target.value) })),
        el("p", { class: "subtitulo campo" }, "Hora de referência: para ver quanto tempo de trabalho cada preço paga (ex.: R$ 30 a R$ 120/h = 15 min). Não é custo nem lucro.")),
      el("div", { class: "acoes-esquerda" }, busca, el("button", { class: "secundario mini", onClick: colarTabela }, "Colar tabela de preços")),
      listaServicos,
      avisoNaoSalvo,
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
