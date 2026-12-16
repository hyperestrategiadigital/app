// Monta o HTML da landing page a partir do conteúdo. Sem navegador: o mesmo código roda na página,
// na prévia do painel e em ferramentas/gerar-landing.mjs, que deixa o conteúdo padrão pronto no index.html.
import { IMAGENS, campanhaValendo, hojeBrasilia } from "./conteudo.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const texto = (s) => esc(s).replace(/\n/g, "<br>");
export const CORES = ["claro", "amarelo", "roxo", "preto"];
const POSICOES = ["direita", "esquerda", "solta", "foto"];
const posicaoDe = (p) => (POSICOES.includes(p.posicao) ? p.posicao : "solta");

/** Só números, com o 55 do Brasil na frente. Vazio quando o número não está completo. */
export function numeroWhatsapp(v) {
  const n = String(v || "").replace(/\D/g, "").replace(/^0+/, "");
  if (n.length === 10 || n.length === 11) return "55" + n;
  return n.length >= 12 && n.length <= 13 ? n : "";
}
export function linkWhatsapp(contato, mensagem) {
  const n = numeroWhatsapp(contato.whatsapp);
  if (n) return `https://wa.me/${n}?text=${encodeURIComponent(mensagem || contato.mensagem || "")}`;
  return /^https:\/\/wa\.me\//.test(contato.linkReserva || "") ? contato.linkReserva : "https://wa.me/";
}

/** "100" vira R$ 100,00 com destaque no valor; texto livre ("sob consulta") aparece como foi escrito. */
export function lerPreco(v) {
  const t = String(v ?? "").trim().replace(/^R\$\s*/i, "");
  if (!t) return null;
  const limpo = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return { livre: t };
  const [inteiro, centavos] = Number(limpo).toFixed(2).split(".");
  return { inteiro: inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, "."), centavos };
}

/** Códigos de medição válidos (vazio quando não tem). Com algum deles, a página pede o aceite de cookies antes de medir. */
export const idPixel = (c) => (/^\d{8,20}$/.test(String(c.rastreio?.pixel || "").trim()) ? String(c.rastreio.pixel).trim() : "");
export const idGoogle = (c) => (/^(G|AW)-[A-Z0-9-]{4,30}$/i.test(String(c.rastreio?.google || "").trim()) ? String(c.rastreio.google).trim().toUpperCase() : "");
export const temRastreio = (c) => !!(idPixel(c) || idGoogle(c));

// Ícones prontos do Font Awesome Free (licença dentro de cada arquivo), pintados pela cor do texto
const icone = (rede) => `<i class="icone" style="--icone:url(/landing/icones/${rede.toLowerCase()}.svg)"></i>`;
const seta = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';

function imagem(p, { cartao = false } = {}) {
  const pronta = IMAGENS[p.imagem];
  const descricao = cartao ? "" : esc(p.nome);
  if (pronta) return `<img src="${pronta.src}" width="${pronta.largura}" height="${pronta.altura}" alt="${descricao}"${cartao ? "" : ' loading="lazy"'}>`;
  // Enviada pelo painel: pagina.js busca no banco e preenche o src
  if (/^img-[a-z0-9-]+$/i.test(p.imagem || "")) return `<img data-img="${esc(p.imagem)}" alt="${descricao}">`;
  return "";
}

export function montar(c, { hoje = hojeBrasilia() } = {}) {
  const promo = campanhaValendo(c, hoje);
  const zap = (rotulo, classe, mensagem) => `<a class="${classe}" href="${esc(linkWhatsapp(c.contato, mensagem))}" target="_blank" rel="noopener">${rotulo}</a>`;
  const nomeDe = (p) => (promo && p.nomeCampanha) || p.nome;
  const precoDe = (p) => (p.mostrarPreco === "sempre" || (p.mostrarPreco !== "nunca" && promo) ? lerPreco(p.preco) : null);
  const produtos = c.produtos.filter((p) => p.visivel !== false);
  const ligadoForm = c.formulario.visivel !== false;
  const precoCurto = (p) => { const v = precoDe(p); return v ? `${p.antesDoPreco ? esc(p.antesDoPreco) + " " : ""}${v.livre ? esc(v.livre) : `R$ ${v.inteiro},${v.centavos}`}` : "Ver como funciona"; };

  const cartoes = produtos.map((p) => {
    const img = imagem(p, { cartao: true });
    return `<a class="cartao img-${posicaoDe(p)}${img ? "" : " sem-imagem"}" href="#${esc(p.id)}" data-edita="produto:${esc(p.id)}">${img}<span><b>${esc(nomeDe(p))}</b><i>${precoCurto(p)}</i></span>${seta}</a>`;
  }).join("");

  const secoes = produtos.map((p) => {
    const v = precoDe(p), img = imagem(p);
    const cor = CORES.includes(p.cor) ? p.cor : "claro", posicao = posicaoDe(p);
    const preco = v ? `<p class="preco">${p.antesDoPreco ? `<small>${esc(p.antesDoPreco)}</small>` : ""}${v.livre ? `<strong class="livre">${esc(v.livre)}</strong>` : `R$ <strong>${v.inteiro}</strong>,${v.centavos}`}${p.depoisDoPreco ? ` <small class="depois">${esc(p.depoisDoPreco)}</small>` : ""}</p>` : "";
    return `
<section class="produto cor-${cor} img-${posicao}${img ? "" : " sem-imagem"}" id="${esc(p.id)}" data-edita="produto:${esc(p.id)}"><div class="dentro"><div class="textos">
${promo && c.campanha.selo ? `<p class="selo">${esc(c.campanha.selo)}</p>` : ""}<h2>${texto((promo && p.tituloCampanha) || p.titulo)}</h2>${p.texto ? `<p>${texto(p.texto)}</p>` : ""}
${p.itens?.length ? `<ul>${p.itens.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}${p.nota ? `<p class="nota">${texto(p.nota)}</p>` : ""}
<div class="fechar">${preco}${zap(esc(p.botao || "Quero saber mais"), "botao", p.mensagem)}</div>${ligadoForm ? `<a class="me-chama" href="#fale" data-interesse="${esc(nomeDe(p))}">Prefiro deixar meu contato</a>` : ""}</div>${img}</div></section>`;
  }).join("");

  // Clientes: com depoimento vira citação; sem, entra na grade de logos
  const deClientes = c.clientes.visivel === false ? [] : c.clientes.itens.filter((x) => x.nome?.trim());
  const logo = (x) => { const i = imagem({ nome: x.nome, imagem: x.imagem }); return i ? `<span class="logo${x.escuro ? " escuro" : ""}">${i}</span>` : ""; };
  const citacoes = deClientes.filter((x) => x.depoimento?.trim()), soLogos = deClientes.filter((x) => !x.depoimento?.trim());
  const clientes = deClientes.length ? `<section class="clientes" id="clientes" data-edita="clientes"><div class="dentro"><h2>${texto(c.clientes.titulo)}</h2>${c.clientes.texto ? `<p>${texto(c.clientes.texto)}</p>` : ""}
${citacoes.length ? `<div class="citacoes">${citacoes.map((x) => `<figure><blockquote>${texto(x.depoimento)}</blockquote><figcaption>${logo(x)}<span><b>${esc(x.autor || x.nome)}</b>${esc(x.autor ? [x.nome, x.servico].filter(Boolean).join(", ") : x.servico || "")}</span></figcaption></figure>`).join("")}</div>` : ""}
${soLogos.length ? `<ul class="logos">${soLogos.map((x) => `<li>${logo(x)}<b>${esc(x.nome)}</b>${x.servico ? `<span>${esc(x.servico)}</span>` : ""}</li>`).join("")}</ul>` : ""}</div></section>` : "";
  const p0 = c.sobre.pessoa || {}, fotoPessoa = imagem({ nome: p0.nome || "Equipe Hyper", imagem: p0.imagem });
  const pessoa = p0.nome || fotoPessoa ? `<div class="pessoa">${fotoPessoa}<span>${p0.nome ? `<b>${esc(p0.nome)}</b>` : ""}${esc(p0.papel)}</span></div>` : "";

  const ligadas = { servicos: c.servicos.visivel !== false && c.servicos.itens.length, sobre: c.sobre.visivel !== false, duvidas: c.duvidas.visivel !== false && c.duvidas.itens.length };
  const menu = [produtos.length && ["servicos-principais", "Serviços"], ligadas.sobre && ["como-trabalhamos", "Como trabalhamos"], ligadas.duvidas && ["duvidas", "Dúvidas"], ligadoForm && ["fale", "Contato"]]
    .filter(Boolean).map(([id, r]) => `<a href="#${id}">${r}</a>`).join("");
  const studio = c.contato.mostrarStudio !== false ? '<a class="studio" href="/studio/">Hyper Studio</a>' : "";
  // Aceita o usuário com ou sem @ e também o endereço completo do perfil
  const usuario = (v) => String(v || "").trim().replace(/^https?:\/\/([a-z-]+\.)?(instagram|facebook|tiktok|linkedin)\.com\/(company\/)?/i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
  const perfis = [["Instagram", "https://www.instagram.com/", c.contato.instagram], ["Facebook", "https://www.facebook.com/", c.contato.facebook], ["TikTok", "https://www.tiktok.com/@", c.contato.tiktok], ["LinkedIn", "https://www.linkedin.com/company/", c.contato.linkedin]]
    .map(([rede, base, v]) => [rede, base, usuario(v)]).filter(([, , u]) => u);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.contato.email || "").trim()) ? c.contato.email.trim() : "";

  const usuarioZap = String(c.contato.usuarioWhatsapp || "").trim().replace(/^@/, "");

  // Formulário de contato: quem envia é o pagina.js (vai para Leads, no Hyper Studio)
  const interesses = [...new Set([...produtos.map(nomeDe), ...(ligadas.servicos ? c.servicos.itens.map((s) => s.nome) : [])].filter(Boolean))];
  const formulario = ligadoForm ? `<form class="ficha" id="fale" data-edita="formulario" onsubmit="return false" novalidate>
<h3>${esc(c.formulario.titulo)}</h3><p>${texto(c.formulario.texto)}</p>
<label>Seu nome<input name="nome" autocomplete="name" maxlength="80" required></label>
<label>WhatsApp com DDD<input name="whatsapp" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="(00) 00000-0000" required></label>
<label>O que você procura?<select name="interesse">${interesses.map((i) => `<option>${esc(i)}</option>`).join("")}<option selected>Ainda não sei</option></select></label>
<label>Conte um pouco (opcional)<textarea name="mensagem" rows="3" maxlength="1000"></textarea></label>
<input class="isca" name="site" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="erro" role="alert" hidden></p><button class="botao" type="submit">${esc(c.formulario.botao)}</button>
<small>${esc(c.formulario.aviso)} <a href="/privacidade/">Política de privacidade</a></small></form>` : "";

  return `<header class="topo"><div class="dentro">
<div class="barra"><img src="/landing/img/logo-branco.png" alt="Hyper" width="366" height="204"><nav class="menu" aria-label="Página">${menu}</nav>${studio}${zap("Falar no WhatsApp", "botao", "")}</div>
<div class="chamada" data-edita="topo"><h1>${texto(c.topo.titulo)}</h1><div><p>${texto(c.topo.texto)}</p>${zap(esc(c.topo.botao), "botao", "")}</div></div>
${cartoes ? `<nav class="cartoes" id="servicos-principais" aria-label="Serviços em destaque">${cartoes}</nav>` : ""}</div></header>
<main>${secoes}
${clientes}
${ligadas.servicos ? `<section class="outros" data-edita="servicos"><div class="dentro"><h2>${texto(c.servicos.titulo)}</h2><ul>${c.servicos.itens.map((s) => `<li>${zap(`<b>${esc(s.nome)}</b><span>${esc(s.texto)}</span>`, "servico", `Oi! Vim pelo site da Hyper e quero saber mais sobre ${s.nome ? s.nome[0].toLowerCase() + s.nome.slice(1) : "os serviços"}.`)}</li>`).join("")}</ul></div></section>` : ""}
${ligadas.sobre ? `<section class="sobre" id="como-trabalhamos" data-edita="sobre"><div class="dentro"><div><h2>${texto(c.sobre.titulo)}</h2><p>${texto(c.sobre.texto)}</p>${pessoa}</div><ol>${c.sobre.etapas.map((e) => `<li><b>${esc(e.nome)}</b><span>${esc(e.texto)}</span></li>`).join("")}</ol></div></section>` : ""}
${ligadas.duvidas ? `<section class="duvidas" id="duvidas" data-edita="duvidas"><div class="dentro"><h2>${texto(c.duvidas.titulo)}</h2><div>${c.duvidas.itens.map((d) => `<details><summary>${esc(d.pergunta)}</summary><p>${texto(d.resposta)}</p></details>`).join("")}</div></div></section>` : ""}</main>
<footer class="final"><div class="dentro"><div class="convite${formulario ? " com-ficha" : ""}"><div data-edita="final"><h2>${texto(c.final.titulo)}</h2><p>${texto(c.final.texto)}</p>${zap(esc(c.final.botao), "botao", "")}</div>${formulario}</div>
<div class="rodape" data-edita="contato"><span>Hyper | Marketing Digital</span><nav class="redes" aria-label="Redes sociais">${perfis.map(([rede, base, u]) => `<a href="${base}${encodeURIComponent(u)}" target="_blank" rel="noopener" aria-label="${rede} @${esc(u)}" title="${rede} @${esc(u)}">${icone(rede)}</a>`).join("")}${`<a href="${esc(linkWhatsapp(c.contato, ""))}" target="_blank" rel="noopener" aria-label="WhatsApp${usuarioZap ? ` @${esc(usuarioZap)}` : ""}" title="WhatsApp${usuarioZap ? ` @${esc(usuarioZap)}` : ""}">${icone("WhatsApp")}</a>`}</nav>${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : ""}<a href="/privacidade/">Política de privacidade</a>${temRastreio(c) ? '<button type="button" class="abrir-cookies">Preferências de cookies</button>' : ""}${c.contato.mostrarStudio !== false ? '<a class="entrar" href="/studio/">Entrar no Hyper Studio</a>' : ""}</div></div></footer>
<div class="fixo">${zap("Falar com a Hyper no WhatsApp", "botao", "")}</div>`;
}
