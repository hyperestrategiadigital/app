// Utilitários de interface: criação de elementos, modais, formulários, avisos e datas.

/** Cria um elemento. attrs aceita class, on{Evento}, dataset e atributos comuns. */
export function el(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "dataset") Object.assign(e.dataset, v);
    else if (k === "style" && typeof v === "object") for (const [p, val] of Object.entries(v)) e.style.setProperty(p, val);
    else if (v === true) e.setAttribute(k, "");
    else e.setAttribute(k, v);
  }
  for (const f of filhos.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    e.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return e;
}

/* ---------------- Datas (sempre "AAAA-MM-DD", horário local) ---------------- */
export function hojeISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function addDias(iso, n) {
  const [a, m, d] = iso.split("-").map(Number);
  return hojeISO(new Date(a, m - 1, d + n));
}
export function dataDe(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
}
export function fmtData(iso, curta = false) {
  if (!iso) return "sem prazo";
  const [a, m, d] = iso.split("-");
  return curta ? `${d}/${m}` : `${d}/${m}/${a}`;
}
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export function fmtDiaSemana(iso) {
  return DIAS[dataDe(iso).getDay()];
}
export function diasAte(iso) {
  return Math.round((dataDe(iso) - dataDe(hojeISO())) / 86400000);
}
export function fmtPrazoRelativo(iso) {
  if (!iso) return "sem prazo";
  const n = diasAte(iso);
  if (n === 0) return "hoje";
  if (n === 1) return "amanhã";
  if (n === -1) return "ontem";
  if (n < 0) return `${-n} dias atrás`;
  if (n < 7) return `${fmtDiaSemana(iso)}, ${fmtData(iso, true)}`;
  return fmtData(iso, true);
}

export const fmtMoeda = (v) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/* ---------------- Avisos ---------------- */
/** Aviso no rodapé. Com { desfazer: fn }, mostra o botão "Desfazer" por 7 segundos. */
let aoAvisarErro = null;
/** O app registra aqui quem guarda os erros mostrados à pessoa (registro de erros). */
export const quandoErro = (fn) => (aoAvisarErro = fn);

/** Aviso rápido no rodapé. `desfazer`: botão Desfazer; `acao`: { rotulo, fn } para um próximo passo (ex.: mandar para aprovação). */
export function avisar(msg, tipo = "ok", { desfazer, acao } = {}) {
  if (tipo === "erro") aoAvisarErro?.(msg);
  document.querySelectorAll(".aviso").forEach((a) => a.remove());
  let fechar;
  const botao = desfazer ? el("button", { class: "link-claro desfazer", onClick: async () => { fechar(); try { await desfazer(); avisar("Desfeito."); } catch (e) { avisar("Não deu para desfazer: " + e.message, "erro"); } } }, "Desfazer") : null;
  const botaoAcao = acao ? el("button", { class: "link-claro desfazer", onClick: async () => { fechar(); try { await acao.fn(); } catch (e) { avisar(e.message, "erro"); } } }, acao.rotulo) : null;
  const t = el("div", { class: `aviso aviso-${tipo}`, role: "status" }, msg, botaoAcao, botao);
  fechar = () => { t.classList.remove("visivel"); setTimeout(() => t.remove(), 300); };
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add("visivel"));
  setTimeout(fechar, desfazer || acao ? 8000 : 3500);
}

/** "1 post" ou "3 posts": o número já com a palavra certa. */
export const plural = (n, um, varios) => `${n} ${Number(n) === 1 ? um : varios}`;

/** Fecha todos os modais abertos. */
export const fecharModais = () => document.querySelectorAll(".modal-fundo").forEach((m) => m.remove());

/** Escapa texto para montar HTML (exportações em PDF). */
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Baixa um arquivo (URL, data: URL ou Blob). */
export function baixar(origem, nome) {
  const href = origem instanceof Blob ? URL.createObjectURL(origem) : origem;
  const a = el("a", { href, download: nome });
  document.body.append(a); a.click(); a.remove();
  if (origem instanceof Blob) setTimeout(() => URL.revokeObjectURL(href), 2000);
}

/* ---------------- Modal ---------------- */
/**
 * `protege`: função que diz se há algo escrito e não salvo (ou true = qualquer campo mexido conta). Nesse caso, Esc, ✕ e o
 * toque fora perguntam antes de fechar. O `fechar` devolvido fecha direto (é o que o botão Salvar usa).
 */
export function abrirModal(titulo, conteudo, { largo = false, aoFechar = null, protege = null } = {}) {
  let aberto = true, mexeu = false, perguntando = false;
  const fechar = () => { if (!aberto) return; aberto = false; fundo.remove(); document.removeEventListener("keydown", esc); aoFechar?.(); };
  const tentarFechar = async () => {
    if (!aberto || perguntando) return;
    if (protege === true ? mexeu : protege?.()) {
      perguntando = true;
      const sair = await confirmar("Você escreveu algo que ainda não foi salvo. Fechar e perder o que escreveu?", { sim: "Fechar sem salvar", nao: "Continuar editando", perde: true }); // aqui o verde é o que preserva o texto
      perguntando = false;
      if (!sair) return;
    }
    fechar();
  };
  // Com uma janela aberta por cima de outra (ex.: post dentro do Produzir semana), o Esc fecha só a de cima
  const esc = (e) => { if (e.key === "Escape" && [...document.querySelectorAll(".modal-fundo")].pop() === fundo) tentarFechar(); };
  const caixa = el("div", { class: `modal${largo ? " modal-largo" : ""}`, role: "dialog", "aria-modal": "true" },
    el("div", { class: "modal-topo" },
      el("h2", {}, titulo),
      el("button", { class: "icone", "aria-label": "Fechar", onClick: tentarFechar }, "✕")),
    conteudo);
  const fundo = el("div", { class: "modal-fundo", onMousedown: (e) => { if (e.target === fundo) tentarFechar(); } }, caixa);
  caixa.addEventListener("input", () => { mexeu = true; });
  fundo.tentarFechar = tentarFechar;
  document.body.append(fundo);
  document.addEventListener("keydown", esc);
  // Quem já começou a preencher não perde o foco para o primeiro campo
  setTimeout(() => { if (!caixa.contains(document.activeElement)) caixa.querySelector("input, select, textarea")?.focus(); }, 30);
  return fechar;
}

export function confirmar(msg, { sim = "Confirmar", nao = "Cancelar", perde = false } = {}) {
  return new Promise((ok) => {
    const fechar = abrirModal("Confirmar", el("div", {},
      el("p", {}, msg),
      el("div", { class: "acoes" },
        el("button", { class: perde ? "confirmar" : "negar", onClick: () => { fechar(); ok(false); } }, nao),
        el("button", { class: perde ? "negar" : "confirmar", onClick: () => { fechar(); ok(true); } }, sim))), { aoFechar: () => setTimeout(() => ok(false)) });
  });
}

/**
 * Formulário genérico em modal.
 * campos: [{ nome, rotulo, tipo: text|textarea|date|time|number|select|checkbox|checklist|multi, opcoes, obrigatorio, dica, largura: "metade" }]
 * Resolve com os valores ou null se cancelado. extras = elementos adicionais (ex.: botão excluir) ao lado dos botões;
 * depois = bloco extra logo abaixo dos campos.
 */
const opcoesSelect = (opcoes = [], valor) => opcoes.map((o) => {
  const [val, rot] = Array.isArray(o) ? o : [o, o];
  return el("option", { value: val, selected: String(val) === String(valor ?? "") }, rot);
});

export function formulario(titulo, campos, valores = {}, { aoSalvar, extras = [], depois = null, rotuloSalvar = "Salvar", largo = false, abas = null } = {}) {
  const entradas = {};
  const condicionais = []; // [{ c, elemento, entrada }] com c.mostrarSe(valores)
  const dinamicos = []; // selects com c.opcoesDe(valores): opções mudam conforme outros campos
  const grade = el("div", { class: "form-grade" });
  for (const c of campos) {
    if (c.tipo === "secao" || c.tipo === "nota") {
      const h = c.tipo === "secao" ? el("h3", { class: "form-secao" }, c.rotulo) : el("p", { class: "form-nota" }, c.rotulo);
      if (c.aba) h.dataset.aba = c.aba;
      grade.append(h);
      if (c.mostrarSe) condicionais.push({ c, elemento: h });
      continue;
    }
    const v = valores[c.nome] ?? c.padrao ?? "";
    let entrada;
    if (c.tipo === "textarea") {
      entrada = el("textarea", { rows: c.linhas || 4, placeholder: c.dica || "" });
      entrada.value = v;
    } else if (c.tipo === "select") {
      entrada = el("select", {}, opcoesSelect(c.opcoesDe ? c.opcoesDe(valores) : c.opcoes, v));
      if (c.opcoesDe) dinamicos.push({ c, entrada });
    } else if (c.tipo === "checkbox") {
      entrada = el("input", { type: "checkbox", checked: !!v });
    } else if (c.tipo === "multi") {
      const sel = new Set(v || []);
      // opções: textos ou pares [valor, rótulo]
      entrada = el("div", { class: "multi" }, (c.opcoes || []).map((o) => { const [valor, rotulo] = Array.isArray(o) ? o : [o, o];
        return el("label", { class: "chip-check" }, el("input", { type: "checkbox", value: valor, checked: sel.has(valor) }), rotulo); }));
      entrada.valor = () => [...entrada.querySelectorAll("input:checked")].map((i) => i.value);
    } else if (c.tipo === "botoes") {
      // Escolha única em botões (ex.: status): um clique muda, sem menu cascata
      let atual = v || c.opcoes?.[0]?.[0] || "";
      entrada = el("div", { class: "botoes-escolha", role: "radiogroup", "aria-label": c.rotulo });
      const desenhar = () => entrada.replaceChildren(...(c.opcoes || []).map(([valor, rotulo]) =>
        el("button", { type: "button", role: "radio", class: `escolha ${valor === atual ? "ativo" : ""}`, "data-valor": valor, "aria-checked": String(valor === atual),
          onClick: () => { atual = valor; desenhar(); entrada.dispatchEvent(new Event("change", { bubbles: true })); } }, rotulo)));
      desenhar();
      entrada.valor = () => atual;
    } else if (c.tipo === "checklist") {
      entrada = editorChecklist(v || []);
    } else if (c.tipo === "cor") {
      entrada = campoCor(v || c.padrao || "#4E2CA3");
    } else {
      entrada = el("input", { type: c.tipo || "text", placeholder: c.dica || "", step: c.tipo === "number" ? "0.01" : undefined });
      entrada.value = v;
    }
    if (c.obrigatorio && entrada.tagName !== "DIV") entrada.required = true;
    entradas[c.nome] = { c, entrada };
    const id = `f-${c.nome}`;
    entrada.id = id;
    const rotulo = el(c.tipo === "botoes" ? "div" : "label", { class: `campo ${c.largura || ""} ${c.tipo === "checkbox" ? "campo-check" : ""}`, for: c.tipo === "botoes" ? undefined : id },
      c.tipo === "checkbox" ? [entrada, el("span", {}, c.rotulo)] : [el("span", {}, c.rotulo), entrada]);
    if (c.aba) rotulo.dataset.aba = c.aba;
    grade.append(rotulo);
    if (c.mostrarSe) condicionais.push({ c, elemento: rotulo, entrada });
  }
  const lerValores = () => {
    const out = {};
    for (const [nome, { c, entrada }] of Object.entries(entradas)) {
      if (c.tipo === "checkbox") out[nome] = entrada.checked;
      else if (c.tipo === "multi" || c.tipo === "checklist" || c.tipo === "cor" || c.tipo === "botoes") out[nome] = entrada.valor();
      else if (c.tipo === "number") out[nome] = entrada.value === "" ? null : Number(entrada.value);
      else out[nome] = entrada.value.trim();
    }
    return out;
  };
  const atualizarVisiveis = () => {
    let v = lerValores();
    for (const { c, entrada } of dinamicos) {
      const opcoes = c.opcoesDe(v);
      const assinatura = JSON.stringify(opcoes);
      if (entrada.dataset.opcoes === assinatura) continue;
      entrada.dataset.opcoes = assinatura;
      entrada.replaceChildren(...opcoesSelect(opcoes, entrada.value));
      v = lerValores();
    }
    for (const { c, elemento, entrada } of condicionais) {
      const mostrar = !!c.mostrarSe(v);
      elemento.hidden = !mostrar;
      if (entrada && c.obrigatorio && entrada.tagName !== "DIV") entrada.required = mostrar;
    }
    mostrarAba();
  };
  // Abas (`abas`: { lista: [[id, rótulo]], quando: (valores) => bool }): os campos com `aba` aparecem um grupo por vez.
  // Sem abas (ou quando `quando` diz que não), tudo aparece junto. Blocos acrescentados depois usam data-aba.
  let abaAtual = abas?.lista[0][0];
  const barraAbas = abas ? el("div", { class: "abas abas-form", role: "tablist" }, abas.lista.map(([id, rotulo]) =>
    el("button", { type: "button", role: "tab", "data-vai": id, onClick: () => { abaAtual = id; mostrarAba(); barraAbas.closest(".modal")?.scrollTo({ top: 0 }); } }, rotulo))) : null;
  function mostrarAba(id) {
    if (!abas) return;
    if (id) abaAtual = id;
    const ligadas = abas.quando ? abas.quando(lerValores()) : true;
    barraAbas.hidden = !ligadas;
    barraAbas.querySelectorAll("button").forEach((b) => { const e = b.dataset.vai === abaAtual; b.classList.toggle("ativa", e); b.setAttribute("aria-selected", String(e)); });
    (grade.closest("form") || grade).querySelectorAll("[data-aba]").forEach((x) => x.classList.toggle("fora-da-aba", ligadas && x.dataset.aba !== abaAtual));
  }
  grade.addEventListener("change", atualizarVisiveis);
  atualizarVisiveis();
  return new Promise((resolver) => {
    let fechar;
    const form = el("form", {
      onSubmit: async (e) => {
        e.preventDefault();
        const out = lerValores();
        const botao = form.querySelector("button[type=submit]");
        botao.disabled = true;
        try {
          if (aoSalvar) await aoSalvar(out);
          resolver(out); // antes de fechar: fechar resolve com null
          fechar();
        } catch (erro) {
          console.error(erro);
          avisar("Não foi possível salvar: " + erro.message, "erro");
          botao.disabled = false;
        }
      }
    }, barraAbas, grade, depois, el("div", { class: "acoes" }, extras,
      el("span", { class: "espaco" }),
      el("button", { type: "button", class: "negar", onClick: () => form.closest(".modal-fundo").tentarFechar() }, "Cancelar"),
      el("button", { type: "submit", class: "confirmar" }, rotuloSalvar)));
    form.lerValores = lerValores;
    form.mostrarAba = mostrarAba;
    // Campo obrigatório vazio em outra aba: leva até ele
    form.addEventListener("invalid", (e) => { const a = e.target.closest("[data-aba]")?.dataset.aba; if (a && a !== abaAtual) mostrarAba(a); }, true);
    let inicial = null;
    setTimeout(() => { inicial = JSON.stringify(lerValores()); mostrarAba(); }); // depois que quem abriu terminou de ajustar os campos
    fechar = abrirModal(titulo, form, { largo, aoFechar: () => resolver(null),
      protege: () => inicial !== null && (JSON.stringify(lerValores()) !== inicial || !!form.querySelector(".secao-atividade textarea")?.value.trim()) });
  });
}

/** Seletor de cor que mostra a cor de verdade: quadrado clicável + código #RRGGBB. */
export function campoCor(valor, aoMudar) {
  const valido = (h) => /^#[0-9a-f]{6}$/i.test(h || "");
  const amostra = el("input", { type: "color", value: valido(valor) ? valor : "#4E2CA3", "aria-label": "Escolher cor" });
  const texto = el("input", { type: "text", value: (valor || "").toUpperCase(), maxlength: 7, class: "hex", "aria-label": "Código da cor" });
  const caixa = el("div", { class: "campo-cor" }, amostra, texto);
  amostra.addEventListener("input", () => { texto.value = amostra.value.toUpperCase(); });
  amostra.addEventListener("change", () => { texto.value = amostra.value.toUpperCase(); aoMudar?.(texto.value); });
  texto.addEventListener("change", () => {
    const v = texto.value.trim().replace(/^([^#])/, "#$1").toUpperCase();
    if (!valido(v)) { avisar("Use o formato #RRGGBB.", "erro"); texto.value = amostra.value.toUpperCase(); return; }
    texto.value = v; amostra.value = v; aoMudar?.(v);
  });
  caixa.valor = () => texto.value.toUpperCase();
  return caixa;
}

/** Bolinha com a cor + o código, para mostrar cores em listas e textos. */
export const amostraCor = (hex) => el("span", { class: "amostra-cor" }, el("span", { class: "bolinha-cor", style: { background: hex } }), hex);

function editorChecklist(itens) {
  const lista = el("ul", { class: "checklist-editor" });
  const add = (texto = "", feito = false) => {
    const cb = el("input", { type: "checkbox", checked: feito, "aria-label": "Feito" });
    const tx = el("input", { type: "text", value: texto, placeholder: "Entrega (ex.: Carrossel | Black Week 20/11)" });
    const li = el("li", {}, cb, tx, el("button", { type: "button", class: "icone", "aria-label": "Remover", onClick: () => li.remove() }, "✕"));
    tx.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); lista.lastChild.querySelector("input[type=text]").focus(); } });
    lista.append(li);
  };
  itens.forEach((i) => add(i.texto, i.feito));
  const caixa = el("div", { class: "checklist-caixa" }, lista,
    el("button", { type: "button", class: "link", onClick: () => { add(); lista.lastChild.querySelector("input[type=text]").focus(); } }, "+ Adicionar entrega"));
  caixa.valor = () => [...lista.children]
    .map((li) => ({ texto: li.querySelector("input[type=text]").value.trim(), feito: li.querySelector("input[type=checkbox]").checked }))
    .filter((i) => i.texto);
  return caixa;
}

/* ---------------- Diversos ---------------- */
export function vazio(msg, acao) {
  return el("div", { class: "vazio" }, el("p", {}, msg), acao || null);
}

export function linkExterno(url, rotulo) {
  if (!url) return null;
  const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  return el("a", { href, target: "_blank", rel: "noopener", class: "link-externo" }, rotulo);
}

export function normalizar(s) {
  return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Botão 🗑 de excluir uma pendência (tira da lista de Pendências; não apaga o post, o orçamento etc.). */
export function botaoExcluirPendencia(rotulo, acao) {
  return el("button", { class: "icone excluir-pendencia", type: "button", title: "Excluir pendência", "aria-label": `Excluir pendência: ${rotulo}`,
    onClick: async (e) => { e.stopPropagation(); e.currentTarget.disabled = true; try { await acao(); } catch (err) { console.error(err); avisar("Não deu para excluir a pendência.", "erro"); } } }, "🗑\uFE0E");
}
