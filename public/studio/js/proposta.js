// Página pública da proposta (proposta.html?t=<token>): o cliente lê a proposta e aceita ou pede ajuste.
// Não pede login. Só funciona com um link válido gerado no app. Responde uma vez (a equipe gera outro link se precisar).
// Como a página de aprovação: Firestore Lite, sem o módulo de login, para abrir rápido.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getFirestore, doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore-lite.js";
import { firebaseConfig } from "./firebase-config.js";
import { el, avisar, fmtData, hojeISO } from "./ui.js";

const app = initializeApp(firebaseConfig);
const token = new URLSearchParams(location.search).get("t") || "";
const raiz = document.getElementById("proposta");
const BANCOS = ["(default)", "default"];
const caminho = () => ["espacos", "hyper", "propostas", token];
const chaveNome = "hyper-aprovacao-nome";

const erro = (texto) => raiz.replaceChildren(el("section", { class: "bloco" }, el("h1", {}, "Link indisponível"), el("p", {}, texto)));

async function abrir() {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  for (const id of BANCOS) {
    try {
      const db = id === "(default)" ? getFirestore(app) : getFirestore(app, id);
      const snap = await getDoc(doc(db, ...caminho()));
      if (snap.exists()) return { db, proposta: snap.data() };
    } catch (e) { console.warn(id, e.code); }
  }
  return null;
}

/** O documento da proposta (o mesmo do PDF) numa moldura sem scripts, com a altura do conteúdo. */
function documento(html) {
  const moldura = el("iframe", { class: "proposta-doc", title: "Proposta", sandbox: "allow-same-origin allow-modals" });
  moldura.srcdoc = html;
  const ajustar = () => { try { moldura.style.height = `${moldura.contentDocument.documentElement.scrollHeight + 8}px`; } catch {} };
  moldura.addEventListener("load", () => { ajustar(); setTimeout(ajustar, 600); });
  addEventListener("resize", ajustar);
  return moldura;
}

function respondida(r) {
  return el("section", { class: `bloco proposta-resposta ${r.aceito ? "aceita" : "ajuste"}` },
    el("h2", {}, r.aceito ? "Proposta aceita ✓" : "Pedido de ajuste enviado"),
    el("p", {}, r.aceito
      ? `Aceita por ${r.nome} em ${fmtData(hojeISO(new Date(r.em)))}. A Hyper vai entrar em contato com o contrato e os próximos passos.`
      : `Pedido de ${r.nome} em ${fmtData(hojeISO(new Date(r.em)))}. A Hyper vai revisar e mandar a proposta atualizada.`),
    r.comentario ? el("p", { class: "subtitulo" }, `“${r.comentario}”`) : null);
}

async function iniciar() {
  const achado = await abrir();
  if (!achado) return erro("Este link expirou ou não existe mais. Peça um novo link para a Hyper.");
  const { db, proposta } = achado;
  if (proposta.expiraEm <= Date.now()) return erro("Esta proposta passou da validade. Peça uma proposta atualizada para a Hyper.");
  const moldura = documento(proposta.html || "");
  const baixar = el("button", { class: "secundario mini", onClick: () => { try { moldura.contentWindow.print(); } catch { avisar("Não deu para abrir a impressão neste navegador.", "erro"); } } }, "⬇ Baixar em PDF");
  const topo = el("header", { class: "tela-topo" },
    el("div", {}, el("h1", {}, proposta.titulo || "Proposta"), el("p", { class: "subtitulo" }, `Para ${proposta.para} · válida até ${fmtData(hojeISO(new Date(proposta.expiraEm)))}`)),
    baixar);
  if (proposta.resposta) return raiz.replaceChildren(topo, respondida(proposta.resposta), moldura);

  let nome = "";
  try { nome = localStorage.getItem(chaveNome) || ""; } catch {}
  const campoNome = el("input", { id: "proposta-nome", type: "text", value: nome, placeholder: "Seu nome completo", autocomplete: "name", maxlength: "80" });
  const portfolio = proposta.pedirPortfolio ? el("input", { id: "proposta-portfolio", type: "checkbox" }) : null;
  const comentario = el("textarea", { id: "proposta-comentario", rows: 3, maxlength: "2000", placeholder: "O que você quer mudar? (ex.: tirar a landing page, mudar a quantidade de posts)" });
  const caixaAjuste = el("div", { class: "proposta-ajuste", hidden: true }, el("label", { class: "campo" }, el("span", {}, "Pedido de ajuste"), comentario),
    el("button", { class: "secundario", onClick: () => responder(false) }, "Enviar pedido de ajuste"));
  const quadro = el("section", { class: "bloco proposta-aceite" },
    el("h2", {}, "Sua resposta"),
    el("label", { class: "campo" }, el("span", {}, "Seu nome"), campoNome),
    portfolio ? el("label", { class: "campo campo-check" }, portfolio, el("span", {}, proposta.textoPortfolio)) : null,
    el("div", { class: "acoes-esquerda" },
      el("button", { class: "confirmar", onClick: () => responder(true) }, "Aceitar a proposta"),
      el("button", { class: "secundario", onClick: () => { caixaAjuste.hidden = false; comentario.focus(); } }, "Pedir ajuste")),
    caixaAjuste,
    el("p", { class: "subtitulo" }, "Ao aceitar, você concorda com o escopo, os valores e as condições desta proposta. O contrato vem em seguida."));

  async function responder(aceito) {
    const quem = campoNome.value.trim().slice(0, 80);
    if (!quem) { avisar("Escreva seu nome antes de responder.", "erro"); campoNome.focus(); return; }
    if (!aceito && !comentario.value.trim()) { avisar("Conte o que você quer ajustar.", "erro"); comentario.focus(); return; }
    try { localStorage.setItem(chaveNome, quem); } catch {}
    const r = { aceito, nome: quem, autorizaPortfolio: !!portfolio?.checked, comentario: aceito ? "" : comentario.value.trim().slice(0, 2000), em: Date.now() };
    try {
      await updateDoc(doc(db, ...caminho()), { resposta: r });
    } catch (e) {
      console.error(e);
      return avisar("Não deu para enviar. Confira a internet e tente de novo.", "erro");
    }
    quadro.replaceWith(respondida(r));
    if (proposta.emailUrl) fetch(proposta.emailUrl, { method: "POST", body: JSON.stringify({
      tipo: "aviso-admins", nome: quem, email: proposta.para,
      detalhe: aceito ? `Aceitou a proposta "${proposta.titulo}" de ${proposta.para}.` : `Pediu ajuste na proposta "${proposta.titulo}" de ${proposta.para}: ${r.comentario}`,
      link: location.origin + location.pathname.replace(/proposta\.html$/, "") + "#/hoje"
    }) }).catch(() => {});
  }

  raiz.replaceChildren(topo, moldura, quadro);
}

iniciar().catch((e) => { console.error(e); erro("Não deu para abrir a proposta agora. Tente de novo em instantes."); });
