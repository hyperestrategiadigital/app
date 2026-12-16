// Conteúdo padrão da landing page da Hyper: o que aparece antes da primeira publicação pelo painel
// (Hyper Studio → Administração → Site) e quando o banco não responde.
// O repositório é público: aqui só entra o que já é público (textos e contatos). Preços se preenchem no painel.
export const PADRAO = {
  topo: {
    titulo: "Sua empresa merece ser bem apresentada no digital.",
    texto: "A Hyper cuida da estratégia e da execução para pequenos e médios negócios.",
    botao: "Conversar no WhatsApp"
  },
  campanha: { ativa: false, selo: "Condição especial de fim de ano", ate: "2027-01-31" },
  produtos: [
    {
      id: "conteudo", visivel: true, cor: "claro", imagem: "calendario", posicao: "direita",
      nome: "Planejamento de conteúdo", nomeCampanha: "Conteúdo para janeiro",
      titulo: "Seu próximo mês já está planejado?", tituloCampanha: "Janeiro pronto para publicar.",
      texto: "Você começa o mês sabendo o que publicar, sem decidir em cima da hora e sem contratar uma gestão mensal.",
      itens: ["8 posts estáticos para o Instagram", "Planejamento estratégico dos conteúdos", "Mini consultoria sobre a sua presença digital", "Orientação para melhorar a bio"],
      nota: "", preco: "", antesDoPreco: "", depoisDoPreco: "", mostrarPreco: "campanha",
      botao: "Quero meu mês planejado", mensagem: "Oi! Vim pelo site da Hyper e quero saber mais sobre o pacote de conteúdo."
    },
    {
      id: "google", visivel: true, cor: "amarelo", imagem: "celular-google", posicao: "esquerda",
      nome: "Google Meu Negócio", nomeCampanha: "",
      titulo: "Quem procura no Google te encontra?", tituloCampanha: "Seu negócio merece ser encontrado.",
      texto: "Quando alguém pesquisa a sua empresa, encontra endereço, horário e contato certos. E quem já é cliente avalia com mais facilidade.",
      itens: ["Criação ou otimização do seu perfil no Google", "Endereço, horários, contatos e descrição organizados", "QR Code que leva direto para as suas avaliações"],
      nota: "A posição nas buscas é definida pelo Google. O serviço cuida da apresentação da sua empresa.", preco: "", antesDoPreco: "", depoisDoPreco: "", mostrarPreco: "campanha",
      botao: "Quero ser encontrado", mensagem: "Oi! Vim pelo site da Hyper e quero saber mais sobre o Google Meu Negócio com QR Code."
    },
    {
      id: "site", visivel: true, cor: "roxo", imagem: "notebook", posicao: "solta",
      nome: "Landing page", nomeCampanha: "Site próprio",
      titulo: "Seu negócio vai além do Instagram?", tituloCampanha: "Comece 2027 com um site próprio.",
      texto: "Uma página feita para a sua empresa, para mandar quando pedirem o site e usar na bio, no cartão de visita e nos anúncios.",
      itens: ["Landing page com a identidade do seu negócio", "Serviços e diferenciais apresentados com clareza", "Contato direto pelo WhatsApp"],
      nota: "", preco: "", antesDoPreco: "", depoisDoPreco: "", mostrarPreco: "campanha",
      botao: "Quero meu site", mensagem: "Oi! Vim pelo site da Hyper e quero saber mais sobre a landing page personalizada."
    }
  ],
  // Clientes da Hyper: preenchido pelo painel (o repositório é público). Sem itens, a parte não aparece
  clientes: { visivel: true, titulo: "Quem já trabalha com a Hyper", texto: "", itens: [] },
  servicos: {
    visivel: true, titulo: "Outros serviços da Hyper",
    itens: [
      { nome: "Gestão de redes sociais", texto: "Planejamento, produção e publicação de conteúdo todo mês." },
      { nome: "Tráfego pago", texto: "Anúncios no Google, no Instagram e no Facebook." },
      { nome: "Planejamento e consultoria", texto: "Um diagnóstico do negócio e um plano para a comunicação." },
      { nome: "Design e audiovisual", texto: "Artes, vídeos e materiais para a sua marca." },
      { nome: "Projetos integrados", texto: "Conteúdo, site, Google e anúncios trabalhando juntos." }
    ]
  },
  sobre: {
    visivel: true, titulo: "Estratégia é tudo.",
    texto: "Antes de produzir, a gente procura entender o seu negócio e o que faz sentido para ele. Atendemos Itararé e região, Curitiba e outras cidades à distância.",
    etapas: [
      { nome: "Diagnóstico", texto: "Entendemos o seu negócio, o seu público e o que já existe." },
      { nome: "Planejamento", texto: "Definimos o caminho e o que entra primeiro." },
      { nome: "Execução", texto: "Produzimos e colocamos no ar." },
      { nome: "Otimização", texto: "Analisamos o resultado e melhoramos." }
    ],
    pessoa: { nome: "", papel: "", imagem: "" }
  },
  duvidas: {
    visivel: true, titulo: "Dúvidas comuns",
    itens: [
      { pergunta: "Preciso contratar uma gestão mensal?", resposta: "Não. O planejamento de conteúdo, o Google Meu Negócio e a landing page são serviços avulsos. Se depois fizer sentido ter acompanhamento todo mês, a gente conversa." },
      { pergunta: "Vocês atendem fora de Itararé?", resposta: "Sim. Atendemos Itararé e região, temos clientes em Curitiba e trabalhamos à distância com outras cidades." },
      { pergunta: "O pacote de conteúdo inclui vídeo?", resposta: "Não. Os 8 posts são artes estáticas. Se você quiser vídeos, conte para a gente e montamos uma proposta separada." },
      { pergunta: "Minha empresa vai ficar em primeiro no Google?", resposta: "Isso ninguém pode prometer, porque a ordem é definida pelo Google. O que a gente faz é deixar o seu perfil completo, correto e fácil de avaliar." }
    ]
  },
  final: { titulo: "Conte o que a sua empresa precisa.", texto: "Se ainda não souber por onde começar, a conversa também serve para isso.", botao: "Conversar com a Hyper" },
  formulario: {
    visivel: true, titulo: "Quer que a Hyper te chame?", texto: "Deixe o seu contato e a gente responde pelo WhatsApp.",
    botao: "Quero que a Hyper me chame", aviso: "Seus dados são usados só para responder ao seu contato.",
    sucessoTitulo: "Recebemos o seu contato.", sucessoTexto: "A gente te chama no WhatsApp. Se quiser adiantar a conversa, é só tocar no botão."
  },
  rastreio: { pixel: "", google: "" },
  privacidade: { responsavel: "", documento: "" },
  contato: {
    whatsapp: "(15) 99600-3592", usuarioWhatsapp: "seja.hyper", linkReserva: "https://wa.me/message/KBAIAGIEMPQWF1",
    mensagem: "Oi! Vim pelo site da Hyper e quero conversar sobre a minha empresa.",
    instagram: "seja.hyper", facebook: "seja.hyper", tiktok: "seja.hyper", linkedin: "seja.hyper", email: "hyperestrategiadigital@gmail.com", mostrarStudio: true
  }
};

/** Imagens que já vêm com o site. As enviadas pelo painel ficam no banco, com id "img-...". */
export const IMAGENS = {
  calendario: { rotulo: "Calendário e celular", src: "/landing/img/calendario.webp", largura: 900, altura: 633 },
  "celular-google": { rotulo: "Celular com o Google", src: "/landing/img/celular-google.webp", largura: 900, altura: 679 },
  notebook: { rotulo: "Notebook com site", src: "/landing/img/notebook.webp", largura: 900, altura: 636 }
};

/** Junta o conteúdo salvo com o padrão: campo novo que ainda não existe no salvo ganha o valor padrão. */
export function completar(salvo) {
  const c = structuredClone(PADRAO);
  if (!salvo || typeof salvo !== "object") return c;
  for (const parte of Object.keys(c)) {
    if (salvo[parte] === undefined) continue;
    c[parte] = Array.isArray(c[parte]) ? (Array.isArray(salvo[parte]) ? salvo[parte] : c[parte]) : { ...c[parte], ...salvo[parte] };
  }
  return c;
}

/** Data de hoje em Brasília ("AAAA-MM-DD"), para a campanha terminar no dia certo em qualquer aparelho. */
export const hojeBrasilia = (agora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
/** A campanha vale até o fim do dia escolhido. */
export const campanhaValendo = (c, hoje = hojeBrasilia()) => !!c.campanha.ativa && (!c.campanha.ate || hoje <= c.campanha.ate);
