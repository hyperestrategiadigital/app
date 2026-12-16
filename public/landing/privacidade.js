// Política de privacidade (/privacidade/): mesmo esquema da landing, com o HTML padrão pronto em public/privacidade/index.html.
// O texto descreve o que o site e o Hyper Studio fazem de verdade. Mudou o que se coleta, onde fica ou quem recebe? Mude aqui também.
import { idPixel, idGoogle, temRastreio, linkWhatsapp } from "./montar.js";

const ATUALIZADA = "16 de dezembro de 2026";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function montarPrivacidade(c) {
  const email = esc(c.contato.email), p = c.privacidade || {};
  const quem = p.responsavel ? `${esc(p.responsavel)}${p.documento ? `, CNPJ ${esc(p.documento)}` : ""} (Hyper Estratégia Digital)` : "a Hyper Estratégia Digital";
  const medidores = [idPixel(c) && "Pixel da Meta (Facebook e Instagram)", idGoogle(c) && "Google (Analytics ou Ads)"].filter(Boolean).join(" e ");
  return `<header class="topo-simples"><div class="dentro"><a href="/" aria-label="Voltar para o site da Hyper"><img src="/landing/img/logo-branco.png" alt="Hyper" width="366" height="204"></a></div></header>
<main class="politica"><a class="voltar" href="/">Voltar para o site</a>
<h1>Política de privacidade</h1><p>Atualizada em ${ATUALIZADA}.</p>
<p>Aqui está o que acontece com os seus dados quando você visita este site, preenche o formulário ou usa o Hyper Studio.</p>
<h2>Quem responde pelos dados</h2>
<p>Quem decide como os dados são usados é ${quem}. Para qualquer assunto sobre eles, escreva para <a href="mailto:${email}">${email}</a>.</p>
<h2>Quando você preenche o formulário</h2>
<p>Guardamos o que você escreve: nome, WhatsApp, o serviço que procura e a mensagem, se houver. Junto vão a data, o tipo de aparelho (celular ou computador) e de onde veio a visita, como o Instagram ou um anúncio.</p>
<p>Usamos esses dados para responder ao seu contato e, se você quiser, preparar uma proposta. A lei chama isso de procedimentos preliminares a um contrato, feitos a seu pedido. Não vendemos os dados nem mandamos para listas de terceiros.</p>
<h2>Quando você chama no WhatsApp</h2>
<p>A conversa acontece no WhatsApp e segue também a política dele. O site só abre a conversa com uma mensagem pronta, que você pode mudar antes de enviar.</p>
<h2>Cookies e dados no seu navegador</h2>
<p>O site guarda no seu navegador uma cópia do conteúdo da página, para abrir mais rápido, e de onde veio a visita, até você fechar a aba. Isso faz o site funcionar e não serve para seguir você em outros sites.</p>
${temRastreio(c) ? `<p>Se você aceitar, usamos também cookies de ${esc(medidores)} para medir visitas, toques no WhatsApp e formulários enviados, e para mostrar anúncios da Hyper. Esses dados vão para essas empresas. Sem o seu aceite, nada disso é carregado. Você pode mudar de ideia quando quiser em <button type="button" class="abrir-cookies">Preferências de cookies</button>.</p>` : `<p>Não usamos cookies de anúncios nem de medição. Se isso mudar, o site vai perguntar antes.</p>`}
<h2>Quando você usa o Hyper Studio</h2>
<p>O Hyper Studio é o sistema de trabalho da Hyper, usado pela equipe e por clientes convidados. O acesso é pela conta Google, de onde recebemos nome, e-mail e foto. Ficam guardados os conteúdos, comentários e aprovações que cada pessoa registra.</p>
<p>Quando alguém conecta uma conta do Facebook, o sistema lê os resultados das páginas, dos perfis do Instagram e dos anúncios autorizados para montar relatórios. A autorização fica só no navegador de quem conectou, e pode ser retirada nas configurações do Facebook.</p>
<h2>Onde ficam e quem vê</h2>
<p>Os contatos do formulário são vistos só pelos administradores da Hyper. Os dados ficam em serviços do Google (Firebase, Gmail e Drive), que hospeda este site, fornece as letras da página e pode usar servidores fora do Brasil. Como acontece em qualquer site, o Google recebe o endereço IP de quem visita.</p>
<h2>Por quanto tempo</h2>
<p>Guardamos o seu contato enquanto houver conversa ou trabalho em andamento, ou até você pedir para apagar. As cópias de segurança são semanais e as antigas são descartadas conforme chegam novas. O que a lei mandar guardar, como documentos fiscais, fica pelo prazo dela.</p>
<h2>Os seus direitos</h2>
<p>Pela Lei Geral de Proteção de Dados (LGPD), você pode pedir para:</p>
<ul><li>saber se temos dados seus e receber uma cópia;</li><li>corrigir o que estiver errado ou desatualizado;</li><li>apagar os dados ou parar de usá-los;</li><li>saber com quem foram compartilhados;</li><li>retirar um consentimento que você deu.</li></ul>
<p>Escreva para <a href="mailto:${email}">${email}</a> ou <a href="${esc(linkWhatsapp(c.contato, "Oi! Quero falar sobre os meus dados pessoais."))}" target="_blank" rel="noopener">chame no WhatsApp</a>. Podemos pedir uma confirmação de que é você mesmo. Se a resposta não resolver, você também pode procurar a Agência Nacional de Proteção de Dados (ANPD).</p>
<h2>Mudanças nesta página</h2>
<p>Se a forma de usar os dados mudar, atualizamos este texto e a data no começo.</p></main>`;
}
