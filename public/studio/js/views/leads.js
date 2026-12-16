// Leads (só administradores): quem preencheu o formulário da landing page, mais os contatos anotados à mão.
// espacos/hyper/leads/{id}: { nome, whatsapp, interesse, mensagem, origem, campanha, aparelho, status, criadoEm, avisado, vistoPor?, lembradoPor?, notas?, manual? }
// O visitante só cria (as regras limitam os campos e a quantidade por minuto); ler e mexer é só de administrador.
import { el, avisar, baixar, confirmar, formulario, fmtData, hojeISO, vazio, fecharModais } from "../ui.js";
import { dados, criar, atualizar, excluir } from "../db.js";
import { eu } from "../permissoes.js";
import { cabecalho, abas } from "./componentes.js";
import { abrirOrcamentoNovo } from "./comercial.js";
import { abrirCliente } from "./clientes.js";
import { numeroWhatsapp } from "../../../landing/montar.js";

export const STATUS_LEAD = [["novo", "Novo"], ["conversa", "Em conversa"], ["proposta", "Proposta enviada"], ["cliente", "Virou cliente"], ["perdido", "Não fechou"]];
const ROTULO = Object.fromEntries(STATUS_LEAD);
const CLASSE = { novo: "alerta", conversa: "andamento", proposta: "andamento", cliente: "ok" };
const ORIGENS = { direto: "Direto no site", "instagram.com": "Instagram", instagram: "Instagram", ig: "Instagram", "facebook.com": "Facebook", facebook: "Facebook", fb: "Facebook", "google.com": "Google", "google.com.br": "Google", google: "Google", "tiktok.com": "TikTok", tiktok: "TikTok" };
const origemDe = (l) => ORIGENS[(l.origem || "").toLowerCase()] || l.origem || "Sem origem";
const dataDe = (l) => { const d = new Date(l.criadoEm || 0); return { dia: hojeISO(d), hora: d.toTimeString().slice(0, 5) }; };

/** Dias que o lead está como "Novo", sem ninguém chamar. */
const diasParado = (l) => (l.status === "novo" && l.criadoEm ? Math.floor((Date.now() - l.criadoEm) / 86400000) : 0);
const LEMBRAR_EM = 2; // dias
/** Leads que esta pessoa ainda não viu: contam no menu e em Pendências até ela abrir Leads (ou as Pendências). */
export const leadsNovos = () => dados.leads.filter((l) => l.status === "novo" && diasParado(l) < LEMBRAR_EM && !l.vistoPor?.includes(eu.uid));
/** Continuam "Novo" depois de 2 dias: lembra uma vez só por pessoa, para não ficar insistindo. */
export const leadsEsquecidos = () => dados.leads.filter((l) => diasParado(l) >= LEMBRAR_EM && !l.lembradoPor?.includes(eu.uid));
export const contarLeads = () => leadsNovos().length + leadsEsquecidos().length;
/** Viu, sai do aviso. A situação continua "Novo" até alguém chamar a pessoa. */
export function marcarLeadsVistos() {
  const com = (lista) => [...new Set([...(lista || []), eu.uid])];
  for (const l of [...leadsNovos(), ...leadsEsquecidos()]) atualizar("leads", l.id, { vistoPor: com(l.vistoPor), ...(diasParado(l) >= LEMBRAR_EM ? { lembradoPor: com(l.lembradoPor) } : {}) }).catch((e) => console.warn("Lead visto:", e.message));
}
const abertoEm = Date.now(), avisados = new Set();
/** Com o Hyper Studio aberto, avisa na hora quem chegou pelo site (uma vez por lead). */
export function avisarLeadNovo() {
  const chegou = leadsNovos().filter((l) => !l.manual && l.criadoEm > abertoEm && !avisados.has(l.id));
  if (!chegou.length) return;
  chegou.forEach((l) => avisados.add(l.id));
  if (location.hash.startsWith("#/leads")) return;
  avisar(chegou.length === 1 ? `Lead novo: ${chegou[0].nome} (${chegou[0].interesse || "sem interesse marcado"})` : `${chegou.length} leads novos pelo site`, "ok", { acao: { rotulo: "Ver", fn: () => { location.hash = "#/leads"; } } });
}

/** Conversa com a primeira mensagem pronta. */
export function linkLead(l) {
  const n = numeroWhatsapp(l.whatsapp);
  const primeiro = String(l.nome || "").trim().split(/\s+/)[0];
  const assunto = l.interesse && l.interesse !== "Ainda não sei" ? ` Vi que você tem interesse em ${l.interesse}.` : "";
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(`Oi, ${primeiro}! Aqui é da Hyper. Recebi o seu contato${l.manual ? "" : " pelo nosso site"}.${assunto} Me conta um pouco do seu negócio?`)}` : "";
}

const campos = [
  { nome: "nome", rotulo: "Nome", obrigatorio: true, largura: "metade" },
  { nome: "whatsapp", rotulo: "WhatsApp com DDD", tipo: "tel", dica: "(00) 00000-0000", largura: "metade" },
  { nome: "interesse", rotulo: "O que procura", dica: "Ex.: landing page", largura: "metade" },
  { nome: "origem", rotulo: "De onde veio", dica: "Ex.: instagram, indicação", largura: "metade" },
  { nome: "status", rotulo: "Situação", tipo: "select", opcoes: STATUS_LEAD, padrao: "novo" },
  { nome: "mensagem", rotulo: "Mensagem", tipo: "textarea", linhas: 3 },
  { nome: "notas", rotulo: "Anotações da Hyper", tipo: "textarea", linhas: 3, dica: "Só administradores veem." }
];
function abrirLead(l = {}) {
  return formulario(l.id ? l.nome : "Novo lead", campos, l, {
    extras: l.id ? [el("button", { type: "button", class: "perigo-texto", onClick: async () => {
      if (await confirmar(`Excluir o lead de ${l.nome}? Os dados da pessoa são apagados de vez.`)) { await excluir("leads", l.id); fecharModais(); avisar("Lead excluído."); }
    } }, "Excluir")] : [],
    aoSalvar: async (v) => {
      if (l.id) await atualizar("leads", l.id, v); else await criar("leads", { ...v, manual: true, avisado: true, vistoPor: [eu.uid] });
      avisar("Lead salvo.");
    }
  });
}

function cartao(l) {
  const { dia, hora } = dataDe(l), conversa = linkLead(l);
  return el("article", { class: `lead ${l.status === "novo" ? "lead-novo" : ""}` },
    el("div", { class: "lead-topo" },
      el("button", { class: "link lead-nome", onClick: () => abrirLead(l) }, l.nome || "Sem nome"),
      el("span", { class: `etiqueta ${CLASSE[l.status] || ""}` }, ROTULO[l.status] || l.status),
      diasParado(l) >= LEMBRAR_EM ? el("span", { class: "etiqueta atrasado" }, `há ${diasParado(l)} dias sem contato`) : null,
      el("span", { class: "espaco" }), el("span", { class: "subtitulo" }, `${fmtData(dia)} às ${hora}`)),
    el("p", { class: "lead-interesse" }, el("strong", {}, l.interesse || "Sem interesse marcado"), ` · ${origemDe(l)}${l.campanha ? ` · campanha ${l.campanha}` : ""}`),
    l.mensagem ? el("p", { class: "lead-mensagem" }, l.mensagem) : null,
    l.notas ? el("p", { class: "nota" }, l.notas) : null,
    el("div", { class: "acoes" },
      conversa ? el("a", { class: "botao-link", href: conversa, target: "_blank", rel: "noopener",
        onClick: () => { if (l.status === "novo") atualizar("leads", l.id, { status: "conversa" }).catch((e) => avisar(e.message, "erro")); } }, `Chamar ${l.whatsapp}`)
        : el("span", { class: "subtitulo" }, l.whatsapp ? `Número incompleto: ${l.whatsapp}` : "Sem WhatsApp"),
      el("button", { class: "secundario", onClick: () => abrirOrcamentoNovo({ para: l.nome, titulo: l.interesse === "Ainda não sei" ? "" : l.interesse || "" }) }, "Fazer orçamento"),
      l.status === "cliente" ? el("button", { class: "secundario", onClick: () => abrirCliente({ contato: l.nome, whatsapp: l.whatsapp }) }, "Cadastrar cliente") : null,
      el("select", { "aria-label": `Situação de ${l.nome}`, onChange: (e) => atualizar("leads", l.id, { status: e.target.value }).catch((x) => avisar(x.message, "erro")) },
        STATUS_LEAD.map(([v, r]) => el("option", { value: v, selected: v === l.status }, r)))));
}

// Texto que começa com = + - @ vira fórmula na planilha: a aspa na frente impede
const celula = (v) => { const t = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
function exportar(lista) {
  const linhas = [["Data", "Nome", "WhatsApp", "Interesse", "Mensagem", "Origem", "Campanha", "Situação", "Anotações"],
    ...lista.map((l) => [`${fmtData(dataDe(l).dia)} ${dataDe(l).hora}`, l.nome, l.whatsapp, l.interesse, l.mensagem, origemDe(l), l.campanha, ROTULO[l.status], l.notas])];
  baixar(new Blob(["﻿" + linhas.map((x) => x.map(celula).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }), `hyper-leads-${hojeISO()}.csv`);
}

export function render({ estado, renderizar }) {
  estado.filtro ??= "todos";
  setTimeout(marcarLeadsVistos); // depois de desenhar: abrir a tela já tira o aviso
  const todos = [...dados.leads].sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0));
  const conta = (s) => todos.filter((l) => l.status === s).length;
  const lista = estado.filtro === "todos" ? todos : todos.filter((l) => l.status === estado.filtro);
  const numero = (n, r, classe = "") => el("div", { class: `numero ${classe}` }, el("strong", {}, n), el("span", {}, r));
  return el("div", { class: "tela" },
    cabecalho("Leads", "Quem pediu contato pelo site, e quem você anotar aqui.",
      todos.length ? el("button", { class: "secundario", onClick: () => exportar(lista) }, "Baixar planilha") : null,
      el("button", { class: "destaque", onClick: () => abrirLead() }, "+ Novo lead")),
    el("div", { class: "resumo" },
      numero(conta("novo"), "Novos", conta("novo") ? "alerta" : ""), numero(conta("conversa") + conta("proposta"), "Em andamento"),
      numero(conta("cliente"), "Viraram clientes"), numero(todos.length, "Total")),
    abas([["todos", "Todos"], ...STATUS_LEAD], estado.filtro, (v) => { estado.filtro = v; renderizar(); }),
    el("div", { class: "leads" }, lista.length ? lista.map(cartao) : vazio(todos.length ? "Nenhum lead nesta situação." : "Nenhum lead ainda. Eles aparecem aqui assim que alguém preencher o formulário do site.")));
}
