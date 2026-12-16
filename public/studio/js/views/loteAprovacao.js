// "+ Novo → Material para aprovação": junta num link só o que o cliente precisa aprovar.
// - Posts que já estão no app (de qualquer semana, ainda não publicados): marca na lista;
// - Material feito fora do app: título, data, formato, legenda e imagens. Cada um vira um post avulso
//   (`extra: true`, "Em produção", produzido), para a resposta do cliente voltar para o post como sempre.
// O link é o mesmo da aprovação (gerarLinkAprovacao), com chave `lote-<hora>` e rótulo "material para aprovação".
import { el, avisar, abrirModal, hojeISO, addDias, fmtData } from "../ui.js";
import { dados, criar, porId, opcoesClientes, marcasDo } from "../db.js";
import { TIPO_CONTEUDO, FORMATOS, rotuloStatusConteudo, statusDaEtapa } from "../constantes.js";
import { gerarLinkAprovacao } from "../aprovacoes.js";
import { salvarArte, comprimirImagem } from "../arquivos.js";

const dataDoPost = (t) => t.dataPublicacao || t.prazo || "";

/** Abre a janela do lote. clienteId/marcaId: já escolhidos (ex.: filtro da tela). */
export function abrirLoteAprovacao({ clienteId = "", marcaId = "" } = {}) {
  const estado = { clienteId, marcaId, marcados: new Set(), novos: [] };
  const corpo = el("div", { class: "lote-aprovacao" });
  const rodape = el("div", { class: "acoes" });
  let fechar = () => {};

  const postsDoCliente = () => dados.tarefas
    .filter((t) => t.tipo === TIPO_CONTEUDO && t.clienteId === estado.clienteId && t.statusConteudo !== "publicado"
      && (!estado.marcaId || (t.marcaId || "") === estado.marcaId)
      && (!dataDoPost(t) || dataDoPost(t) >= addDias(hojeISO(), -7)))
    .sort((a, b) => (dataDoPost(a) || "9999").localeCompare(dataDoPost(b) || "9999"));

  const novoMaterial = () => ({ titulo: "", data: hojeISO(), formato: "Estático", copy: "", arquivos: [] });

  const desenhar = () => {
    const marcas = estado.clienteId ? marcasDo(estado.clienteId) : [];
    const lista = estado.clienteId ? postsDoCliente() : [];
    const total = estado.marcados.size + estado.novos.filter((n) => n.titulo.trim()).length;
    corpo.replaceChildren(...[
      el("p", { class: "subtitulo" }, "Junte num link só o que o cliente precisa aprovar: posts que já estão no app e material feito fora dele."),
      el("div", { class: "form-grade" },
        el("label", { class: "campo metade" }, el("span", {}, "Cliente"),
          el("select", { id: "lote-cliente", onChange: (e) => { estado.clienteId = e.target.value; estado.marcaId = ""; estado.marcados.clear(); desenhar(); } },
            [["", "Escolha o cliente"], ...opcoesClientes(false)].map(([v, r]) => el("option", { value: v, selected: v === estado.clienteId }, r)))),
        marcas.length ? el("label", { class: "campo metade" }, el("span", {}, "Marca"),
          el("select", { id: "lote-marca", onChange: (e) => { estado.marcaId = e.target.value; estado.marcados.clear(); desenhar(); } },
            [["", "Todas / institucional"], ...marcas.map((m) => [m.id, m.nome])].map(([v, r]) => el("option", { value: v, selected: v === estado.marcaId }, r)))) : null),
      !estado.clienteId ? null : el("section", {},
        el("h3", { class: "form-secao" }, `Posts que já estão no app (${lista.length})`,
          lista.length ? el("button", { type: "button", class: "link", onClick: () => { const todos = lista.every((t) => estado.marcados.has(t.id)); lista.forEach((t) => (todos ? estado.marcados.delete(t.id) : estado.marcados.add(t.id))); desenhar(); } },
            lista.every((t) => estado.marcados.has(t.id)) ? "Desmarcar todos" : "Marcar todos") : null),
        lista.length ? el("ul", { class: "lista-lote" }, lista.map((t) => el("li", {},
          el("label", { class: "campo-check" },
            el("input", { type: "checkbox", checked: estado.marcados.has(t.id), onChange: (e) => { e.target.checked ? estado.marcados.add(t.id) : estado.marcados.delete(t.id); desenhar(); } }),
            el("span", {}, el("strong", {}, dataDoPost(t) ? fmtData(dataDoPost(t), true) : "sem data"), ` · ${t.titulo || "(sem título)"}`,
              el("span", { class: "subtitulo" }, ` · ${[t.formato, rotuloStatusConteudo(t.statusConteudo || "ideia"), t.qtdArtes ? `${t.qtdArtes} imagem(ns)` : ""].filter(Boolean).join(" · ")}`))))))
          : el("p", { class: "subtitulo" }, "Nenhum post aberto deste cliente a partir da semana passada.")),
      !estado.clienteId ? null : el("section", {},
        el("h3", { class: "form-secao" }, "Material feito fora do app"),
        el("p", { class: "subtitulo" }, "Cada um vira um post avulso no calendário, e a resposta do cliente volta para ele."),
        ...estado.novos.map((n, i) => el("div", { class: "material-lote" },
          el("div", { class: "form-grade" },
            el("label", { class: "campo" }, el("span", {}, "Título"), el("input", { type: "text", value: n.titulo, "aria-label": `Título do material ${i + 1}`, onInput: (e) => { n.titulo = e.target.value; atualizarRodape(); } })),
            el("label", { class: "campo metade" }, el("span", {}, "Data de publicação"), el("input", { type: "date", value: n.data, onChange: (e) => (n.data = e.target.value) })),
            el("label", { class: "campo metade" }, el("span", {}, "Formato"), el("select", { onChange: (e) => (n.formato = e.target.value) }, FORMATOS.map((f) => el("option", { value: f, selected: f === n.formato }, f)))),
            el("label", { class: "campo" }, el("span", {}, "Legenda"), el("textarea", { rows: 3, value: n.copy, onInput: (e) => (n.copy = e.target.value) }, n.copy)),
            el("label", { class: "campo" }, el("span", {}, "Imagens (na ordem do carrossel)"),
              el("input", { type: "file", accept: "image/*", multiple: true, "aria-label": `Imagens do material ${i + 1}`, onChange: (e) => { n.arquivos = [...e.target.files]; } }))),
          el("button", { type: "button", class: "perigo-texto", onClick: () => { estado.novos.splice(i, 1); desenhar(); } }, "Remover"))),
        el("button", { type: "button", class: "secundario mini", onClick: () => { estado.novos.push(novoMaterial()); desenhar(); } }, "+ Adicionar material"))
    ].filter(Boolean));
    atualizarRodape(total);
  };

  const botao = el("button", { type: "button", class: "destaque", onClick: () => gerar() });
  function atualizarRodape(total = estado.marcados.size + estado.novos.filter((n) => n.titulo.trim()).length) {
    botao.textContent = `🔗 Gerar link para aprovação${total ? ` (${total})` : ""}`;
    botao.disabled = !estado.clienteId || !total;
  }
  rodape.replaceChildren(el("button", { type: "button", class: "secundario", onClick: () => fechar() }, "Cancelar"), botao);

  async function gerar() {
    const novos = estado.novos.filter((n) => n.titulo.trim());
    botao.disabled = true;
    botao.textContent = novos.length ? "Criando os posts…" : "Gerando o link…";
    try {
      const criados = [];
      for (const n of novos) {
        const post = {
          tipo: TIPO_CONTEUDO, titulo: n.titulo.trim(), clienteId: estado.clienteId, marcaId: estado.marcaId || "",
          dataPublicacao: n.data || hojeISO(), prazo: n.data || hojeISO(), formato: n.formato, copy: n.copy || "",
          statusConteudo: "producao", status: statusDaEtapa("producao"), produzido: true, extra: true, checklist: [], responsavel: ""
        };
        const ref = await criar("tarefas", post);
        for (const f of n.arquivos) await salvarArte(estado.clienteId, ref.id, await comprimirImagem(f), { origem: "final", nome: f.name });
        criados.push({ ...post, id: ref.id, qtdArtes: n.arquivos.length });
      }
      // Os posts recém-criados ainda podem não estar em `dados`: junta as duas fontes
      const lista = [...[...estado.marcados].map((id) => porId("tarefas", id)).filter(Boolean),
        ...criados.map((c) => porId("tarefas", c.id) || c)];
      fechar();
      await gerarLinkAprovacao(estado.clienteId, `lote-${Date.now()}`, estado.marcaId || undefined, { lista, rotulo: "material para aprovação" });
    } catch (e) {
      console.error(e);
      avisar(`Não deu para gerar o link: ${e.message}`, "erro");
      atualizarRodape();
    }
  }

  desenhar();
  fechar = abrirModal("Material para aprovação", el("div", {}, corpo, rodape), { largo: true, protege: true });
}
