// Proposta por link: o cliente abre proposta.html?t=<token> (sem login), lê a proposta e aceita ou pede ajuste.
// Só administradores geram (o Financeiro é só deles). A fotografia não leva custos, margem nem observações internas:
// é o mesmo documento do PDF da proposta.
// espacos/hyper/propostas/{token}: { orcamentoId, clienteId, para, titulo, html, pedirPortfolio, textoPortfolio,
//   emailUrl, expiraEm, criadoEm, atualizadoEm, resposta?, aplicadaEm? }
// resposta (o cliente grava uma vez): { aceito: true | false, nome, autorizaPortfolio, comentario, em }
// A resposta volta para o orçamento (`respostaProposta`) e aparece em Pendências até alguém marcar como vista.
import { el, avisar, abrirModal, hojeISO, addDias, fmtData, botaoExcluirPendencia } from "./ui.js";
import { dados, porId, salvarComId, atualizar, espacoInfo } from "./db.js";
import { ehAdmin } from "./permissoes.js";
import { documentoOrcamento } from "./comercial.js";

/** Dias sem resposta para o orçamento enviado aparecer em Pendências. */
export const DIAS_SEM_RETORNO = 3;
const LINK_BASE = location.origin + location.pathname.replace(/[^/]*$/, "");
export const linkProposta = (token) => `${LINK_BASE}proposta.html?t=${token}`;
const novoToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Cria (ou atualiza, enquanto o cliente não respondeu) o link da proposta e mostra para copiar ou mandar no WhatsApp.
 * O orçamento passa para "Enviado" e guarda quando foi enviado (para o lembrete de retorno).
 */
export async function gerarLinkProposta(o) {
  const atual = o.propostaToken ? porId("propostas", o.propostaToken) : null;
  const token = atual && atual.expiraEm > Date.now() && !atual.resposta ? atual.id : novoToken();
  // A autorização de portfólio é o cliente que marca no link (não sai pronta no documento)
  const html = await documentoOrcamento({ ...o, autorizaPortfolio: false });
  const dias = Math.max(Number(o.validade) || 0, 7);
  await salvarComId("propostas", token, {
    orcamentoId: o.id, clienteId: o.clienteId || "", para: o.para || "", titulo: o.titulo || o.descricao || "",
    html, pedirPortfolio: !!o.autorizaPortfolio, textoPortfolio: "Autorizo a Hyper Estratégia Digital a divulgar os materiais finalizados e públicos desenvolvidos para a minha marca em portfólio, redes sociais e apresentações comerciais, preservando informações confidenciais e dados estratégicos.",
    emailUrl: espacoInfo.emailUrl || "", expiraEm: Date.now() + dias * 86400000,
    criadoEm: atual?.criadoEm || Date.now(), atualizadoEm: Date.now()
  });
  await atualizar("orcamentos", o.id, {
    propostaToken: token, status: o.status === "rascunho" ? "enviado" : o.status, enviadoEm: o.enviadoEm || Date.now(), lembrarEm: ""
  });
  const link = linkProposta(token);
  const texto = `Olá! Segue a proposta ${o.titulo ? `"${o.titulo}" ` : ""}da Hyper. Por este link você lê tudo e já pode aceitar ou pedir ajustes: ${link}`;
  abrirModal("Link da proposta", el("div", { class: "link-aprovacao" },
    el("p", {}, "Mande para o cliente. Ele lê a proposta, aceita ou pede ajuste", o.autorizaPortfolio ? " e marca se autoriza o portfólio" : "", ". A resposta aparece em Pendências, no Hoje."),
    el("input", { type: "text", value: link, readonly: true, "aria-label": "Link da proposta", onFocus: (e) => e.target.select() }),
    el("div", { class: "acoes" },
      el("button", { class: "destaque", onClick: async () => { await navigator.clipboard.writeText(texto).catch(() => {}); avisar("Mensagem com o link copiada."); } }, "Copiar mensagem"),
      el("a", { class: "botao-link secundario", href: `https://wa.me/?text=${encodeURIComponent(texto)}`, target: "_blank", rel: "noopener" }, "Mandar no WhatsApp"),
      el("a", { class: "botao-link secundario", href: link, target: "_blank", rel: "noopener" }, "Ver como o cliente vê")),
    el("p", { class: "subtitulo" }, `Vale ${dias} dias. Se mudar o orçamento antes da resposta, gere o link de novo: é o mesmo endereço, atualizado.`)));
  return token;
}

/* ---------------- Respostas voltando para o orçamento ---------------- */

const aplicando = new Set();

/** Leva as respostas novas dos links para os orçamentos (administrador, sempre que os dados mudam). */
export async function aplicarPropostas() {
  if (!ehAdmin()) return;
  for (const p of dados.propostas || []) {
    if (!p.resposta || p.aplicadaEm || aplicando.has(p.id)) continue;
    const o = porId("orcamentos", p.orcamentoId);
    if (!o) continue;
    aplicando.add(p.id);
    try {
      const r = p.resposta;
      await atualizar("orcamentos", o.id, {
        respostaProposta: { aceito: !!r.aceito, nome: r.nome || "", comentario: r.comentario || "", autorizaPortfolio: !!r.autorizaPortfolio, pediuPortfolio: !!p.pedirPortfolio, em: r.em || Date.now(), vistoEm: 0 },
        // Aceita: aprovado (o contrato é outro passo). Ajuste: volta para rascunho, para a equipe revisar e mandar de novo
        status: r.aceito ? "aprovado" : "rascunho",
        ...(r.aceito ? { aceitoEm: r.em || Date.now(), aceitoPor: r.nome || "" } : {}),
        ...(r.aceito && p.pedirPortfolio ? { autorizaPortfolio: !!r.autorizaPortfolio } : {})
      });
      await salvarComId("propostas", p.id, { aplicadaEm: Date.now() });
    } catch (e) { console.warn("Resposta da proposta:", e); }
    finally { aplicando.delete(p.id); }
  }
}

/* ---------------- Pendências do comercial (administradores) ---------------- */

const orcamentosReais = () => (dados.orcamentos || []).filter((o) => !o.modelo);

/** Respostas de clientes ainda não vistas pela equipe. */
export const propostasRespondidas = () => (ehAdmin() ? orcamentosReais().filter((o) => o.respostaProposta && !o.respostaProposta.vistoEm) : []);

/** Validade da proposta (data + dias), ou "" sem validade. */
export const validadeAte = (o) => (o.validade ? addDias(o.data || hojeISO(), Number(o.validade)) : "");

/** Enviados sem resposta há mais de 3 dias, ou com a validade vencida (some por 3 dias com "Lembrar depois"; 🗑 tira de vez). */
export function orcamentosSemRetorno() {
  if (!ehAdmin()) return [];
  const hoje = hojeISO();
  const limite = Date.now() - DIAS_SEM_RETORNO * 86400000;
  return orcamentosReais().filter((o) => o.status === "enviado" && !o.pendenciaDispensada && !(o.respostaProposta && !o.respostaProposta.vistoEm)
    && (!o.lembrarEm || o.lembrarEm <= hoje)
    && ((o.enviadoEm && o.enviadoEm < limite) || (validadeAte(o) && validadeAte(o) < hoje)));
}

export const contarPendenciasComercial = () => propostasRespondidas().length + orcamentosSemRetorno().length;

/** Seção "Propostas" da janela de Pendências. */
export function listaPendenciasComercial(aoMudar, fechar) {
  const abrirOrc = async (o) => { fechar(); (await import("./views/comercial.js")).abrirOrcamentoNovo(o); };
  const gerarContrato = async (o) => { fechar(); await (await import("./views/comercial.js")).contratoDoOrcamento(o); };
  const visto = async (o) => { await atualizar("orcamentos", o.id, { respostaProposta: { ...o.respostaProposta, vistoEm: Date.now() } }); aoMudar(); };
  const respondidas = propostasRespondidas().map((o) => {
    const r = o.respostaProposta;
    return el("li", { class: "pendencia-proposta" },
      el("div", { class: "com-acao" }, el("div", {}, el("strong", {}, o.titulo || o.para), ` · ${o.para}`),
        botaoExcluirPendencia(o.titulo || o.para, async () => { await visto(o); avisar("Pendência excluída.", "ok", { desfazer: async () => { await atualizar("orcamentos", o.id, { respostaProposta: { ...r, vistoEm: 0 } }); aoMudar(); } }); })),
      el("p", {}, r.aceito ? `✓ Aceita por ${r.nome || "o cliente"} em ${fmtData(hojeISO(new Date(r.em)))}` : `✎ ${r.nome || "O cliente"} pediu ajuste: “${r.comentario || "sem comentário"}”`,
        r.aceito && r.pediuPortfolio ? (r.autorizaPortfolio ? " · autorizou o portfólio" : " · não autorizou o portfólio") : ""),
      el("div", { class: "acoes-esquerda" },
        r.aceito ? el("button", { class: "mini", onClick: () => gerarContrato(o) }, "📄 Gerar contrato") : null,
        el("button", { class: "secundario mini", onClick: () => abrirOrc(o) }, "Abrir orçamento"),
        el("button", { class: "secundario mini", onClick: () => visto(o) }, "Ok, visto")));
  });
  const hoje = hojeISO();
  const parados = orcamentosSemRetorno().map((o) => {
    const vencida = validadeAte(o) && validadeAte(o) < hoje;
    const dias = o.enviadoEm ? Math.floor((Date.now() - o.enviadoEm) / 86400000) : 0;
    return el("li", { class: "pendencia-proposta" },
      el("div", { class: "com-acao" }, el("div", {}, el("strong", {}, o.titulo || o.para), ` · ${o.para}`),
        botaoExcluirPendencia(o.titulo || o.para, async () => {
          await atualizar("orcamentos", o.id, { pendenciaDispensada: true }); aoMudar();
          avisar("Pendência excluída. O orçamento continua em Orçamentos.", "ok", { desfazer: async () => { await atualizar("orcamentos", o.id, { pendenciaDispensada: false }); aoMudar(); } });
        })),
      el("p", {}, vencida ? `Validade vencida em ${fmtData(validadeAte(o))}, sem resposta.` : `Enviado há ${dias} dias, sem resposta. Vale um retorno ao cliente.`),
      el("div", { class: "acoes-esquerda" },
        el("button", { class: "secundario mini", onClick: () => abrirOrc(o) }, "Abrir orçamento"),
        el("button", { class: "secundario mini", onClick: async () => { await atualizar("orcamentos", o.id, { lembrarEm: addDias(hoje, DIAS_SEM_RETORNO) }); aoMudar(); } }, `Lembrar em ${DIAS_SEM_RETORNO} dias`),
        el("button", { class: "perigo-texto", onClick: async () => { await atualizar("orcamentos", o.id, { status: "recusado" }); aoMudar(); } }, "Marcar como recusado")));
  });
  if (!respondidas.length && !parados.length) return el("p", { class: "subtitulo" }, "Nenhuma proposta esperando você.");
  return el("ul", { class: "lista-pendencias-propostas" }, ...respondidas, ...parados);
}
