// Pendências: tudo o que espera por alguém da equipe, num lugar só (card "Pendências" do Hoje e número no menu).
// - leads novos do site (administradores): chamar no WhatsApp, na tela Leads;
// - respostas de clientes pelo link de aprovação (quem é do conteúdo): ver e decidir;
// - pedidos de acesso de usuários novos ou de mais acesso (administradores): liberar em Usuários;
// - compromissos esperando a Google Agenda;
// - propostas (administradores): respostas dos clientes pelo link e orçamentos enviados sem retorno.
import { el, abrirModal, avisar, confirmar, botaoExcluirPendencia, plural } from "./ui.js";
import { dados, atualizar, excluir } from "./db.js";
import { pode, ehAdmin } from "./permissoes.js";
import { respostasPendentes, listaRespostas } from "./aprovacoes.js";
import { avisoPendentes } from "./compromissos.js";
import { contarPendenciasComercial, listaPendenciasComercial, propostasRespondidas, orcamentosSemRetorno } from "./propostas.js";
import { leadsNovos, leadsEsquecidos, contarLeads, marcarLeadsVistos } from "./views/leads.js";
import { hojeISO } from "./ui.js";

const pedidosDeAcesso = () => (ehAdmin() ? dados.membros.filter((m) => m.status === "pendente" || m.pedido) : []);
const agendaEsperando = () => dados.compromissos.filter((c) => c.sincronizar && !c.googleEventId && (c.data || "") >= hojeISO());

/** Quantas pendências a pessoa tem agora (o número do card e do menu). */
export function contarPendencias() {
  return (pode("conteudo") ? respostasPendentes().length : 0) + contarLeads() + pedidosDeAcesso().length + (agendaEsperando().length ? 1 : 0) + contarPendenciasComercial();
}

/** Resumo curto para o card (ex.: "3 respostas de cliente · 1 pedido de acesso"). */
export function resumoPendencias() {
  const r = pode("conteudo") ? respostasPendentes().length : 0;
  const p = pedidosDeAcesso().length;
  const a = agendaEsperando().length;
  const pr = propostasRespondidas().length, sr = orcamentosSemRetorno().length;
  const l = leadsNovos().length, le = leadsEsquecidos().length;
  return [l ? plural(l, "lead novo", "leads novos") : "", le ? `${plural(le, "lead", "leads")} sem contato` : "", r ? `${plural(r, "resposta", "respostas")} de cliente` : "", pr ? plural(pr, "proposta respondida", "propostas respondidas") : "", sr ? `${plural(sr, "orçamento", "orçamentos")} sem retorno` : "", p ? `${plural(p, "pedido", "pedidos")} de acesso` : "", a ? `${plural(a, "compromisso", "compromissos")} na agenda` : ""].filter(Boolean).join(" · ");
}

/** Janela com todas as pendências, em seções. */
export function abrirPendencias(abrirPost, aoMudar = () => {}) {
  const corpo = el("div", { class: "pendencias" });
  const montar = () => {
    const pedidos = pedidosDeAcesso();
    const secoes = [
      ehAdmin() && leadsNovos().length ? el("section", { class: "secao-pendencias" },
        el("h3", {}, `Leads novos (${leadsNovos().length})`),
        el("p", { class: "subtitulo" }, leadsNovos().slice(0, 5).map((l) => `${l.nome} (${l.interesse || "sem interesse marcado"})`).join(", ")),
        el("a", { class: "botao-link mini", href: "#/leads", onClick: () => fechar() }, "Chamar em Leads →")) : null,
      ehAdmin() && leadsEsquecidos().length ? el("section", { class: "secao-pendencias" },
        el("h3", {}, `Leads sem contato (${leadsEsquecidos().length})`),
        el("p", { class: "subtitulo" }, `Chegaram há 2 dias ou mais e continuam como "Novo": ${leadsEsquecidos().slice(0, 5).map((l) => l.nome).join(", ")}.`),
        el("a", { class: "botao-link mini", href: "#/leads", onClick: () => fechar() }, "Chamar em Leads →")) : null,
      // Só aparecem as partes que têm algo esperando
      pode("conteudo") && respostasPendentes().length ? el("section", { class: "secao-pendencias" },
        el("h3", {}, `Respostas dos clientes (${respostasPendentes().length})`),
        el("p", { class: "subtitulo" }, "O que os clientes responderam pelo link de aprovação. Veja os pedidos e decida se usa a legenda sugerida."),
        listaRespostas(abrirPost, () => { montar(); aoMudar(); })) : null,
      ehAdmin() && contarPendenciasComercial() ? el("section", { class: "secao-pendencias" },
        el("h3", {}, `Propostas (${contarPendenciasComercial()})`),
        el("p", { class: "subtitulo" }, "Respostas dos clientes pelo link da proposta e orçamentos enviados que ainda não tiveram retorno."),
        listaPendenciasComercial(() => { montar(); aoMudar(); }, () => fechar())) : null,
      ehAdmin() && pedidos.length ? el("section", { class: "secao-pendencias" },
        el("h3", {}, `Pedidos de acesso (${pedidos.length})`),
        el("ul", { class: "lista-pedidos" }, pedidos.map((m) => el("li", { class: "com-acao" },
          el("span", {}, el("strong", {}, m.nome || m.email), ` · ${m.status === "pendente" ? "quer entrar no Hyper Studio" : "pediu mais acesso"}`),
          // Excluir = recusar o pedido (quem pediu para entrar sai da lista de usuários; quem pediu mais acesso fica como está)
          botaoExcluirPendencia(m.nome || m.email, async () => {
            const pendente = m.status === "pendente";
            if (!(await confirmar(pendente ? `Recusar o pedido de ${m.nome || m.email} para entrar no Hyper Studio?` : `Recusar o pedido de mais acesso de ${m.nome || m.email}? O acesso atual continua.`))) return;
            if (pendente) await excluir("membros", m.id); else await atualizar("membros", m.id, { pedido: null });
            avisar("Pedido recusado.");
            montar(); aoMudar();
          })))),
        el("a", { class: "botao-link mini", href: "#/usuarios", onClick: () => fechar() }, "Liberar em Usuários e equipe →")) : null,
      agendaEsperando().length ? el("section", { class: "secao-pendencias" },
        el("div", { class: "com-acao" }, el("h3", {}, "Google Agenda"),
          // Excluir = parar de mandar esses compromissos para a agenda (eles continuam no app)
          botaoExcluirPendencia("Google Agenda", async () => {
            const lista = agendaEsperando();
            if (!(await confirmar(`Parar de mandar ${plural(lista.length, "compromisso", "compromissos")} para a Google Agenda? Eles continuam no app.`))) return;
            for (const c of lista) await atualizar("compromissos", c.id, { sincronizar: false });
            montar(); aoMudar();
            avisar("Pendência excluída.", "ok", { desfazer: async () => { for (const c of lista) await atualizar("compromissos", c.id, { sincronizar: true }); montar(); aoMudar(); } });
          })),
        avisoPendentes()) : null
    ].filter(Boolean);
    corpo.replaceChildren(...(contarPendencias() ? secoes : [el("p", {}, "Tudo em dia. Nenhuma pendência. ✓"), ...secoes]));
  };
  montar();
  const fechar = abrirModal("Pendências", corpo, { largo: true, aoFechar: aoMudar });
  if (ehAdmin()) marcarLeadsVistos(); // já viu: o aviso sai, e a lista desta janela continua até fechar
  return fechar;
}
