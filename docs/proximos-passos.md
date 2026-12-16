# Próximos passos e ideias (registro interno)

Lista viva do que ficou para depois, das ideias que saíram do app e de sugestões novas. Não aparece no app.
Quando o Matheus pedir "o próximo passo", comece por aqui: confira o que já foi feito, recomende **um** passo com o porquê e pergunte antes de começar o que for grande.
Ao terminar algo daqui, mova para "Feito" com a data. Ao surgir uma ideia nova, anote na seção certa.
O repositório é público: nada de nomes de clientes, valores ou dados internos neste arquivo.

## Como escolher o próximo passo

1. **Risco antes de novidade:** o que pode quebrar, ficar lento ou estourar a cota gratuita do Firebase vem primeiro.
2. **Uso diário da equipe:** depois, o que tira atrito do dia a dia (Hoje, Tarefas, Planejamento, criar copy).
3. **Cliente:** o que deixa o portal e a aprovação mais simples.
4. **Novidade grande** (imagem, integrações) só com a base estável, e começando pelo menor pedaço útil.

## Fila curta

- **Espaço por agência:** hoje tudo fica em `espacos/hyper`. Para outras agências usarem o Studio, cada uma precisa do próprio espaço, regras e cobrança. O Matheus deixou para outra hora (16/12/2026).

## Catálogo 2027 (o que ficou para depois)

- **Produtos comerciais (pacotes):** Projeto Escalada Digital, Estruturação Digital para Negócios Locais, Campanhas, Marca Pessoal, Produções Audiovisuais, Guia Hyper. Os modelos de orçamento já existem (30/11/2026): falta montar esses pacotes como modelos.
- **Tempo real gasto por serviço:** o catálogo já guarda o tempo estimado (`tempoMin`); falta registrar o tempo efetivo nas tarefas para comparar.
- **Contrato, próximos passos:** assinatura eletrônica integrada (hoje: baixar o PDF, assinar fora e marcar "Assinado" em Financeiro → Contratos); número do contrato e da proposta (`{{NUMERO_CONTRATO}}`, `{{NUMERO_PROPOSTA}}`); responsável pela aprovação e canais oficiais de comunicação; descrição contratual separada da comercial em cada serviço do catálogo (hoje o contrato usa as entregas da proposta); mais de um contrato por cliente ao mesmo tempo (hoje é um por cliente, com as cópias assinadas guardadas).
- **Rentabilidade por cliente/contrato:** o orçamento já mostra custos e margem quando os custos estão cadastrados; levar isso para os contratos e o Financeiro.

## Tráfego pago (em Beta)

Feito em 26/11/2026: números dos anúncios da Meta (investido, leads, custo por lead, conversas, alcance, cliques) no cartão do cliente e nos Relatórios.
Para tirar o Beta:
- Matheus acrescentar `ads_read` na configuração do Login para Empresas do app da Meta e conferir os números com o Gerenciador de Anúncios.
- **Voltar o aviso de manutenção atrasada no Hoje** (feito e tirado em 26/11/2026 a pedido do Matheus: incomodava enquanto o tráfego está em Beta). A função `manutencoesAtrasadas()` está pronta em `views/trafego.js`; o aviso era uma faixa no Hoje, só para quem é do tráfego, com os clientes sem manutenção há mais de 7 dias. Pensar em ligar por pessoa (quem cuida do tráfego) ou só para o responsável da conta.
- Levar os números dos anúncios para o PDF do relatório.
- Escolher o período nos cartões (hoje fixo em 30 dias) e ver por campanha.
- Depois: Google Ads (API exige conta de desenvolvedor aprovada; ver custo e prazo antes).

## Ideias que saíram e podem voltar (só quando o Matheus pedir)

Saíram em 11/2026 para o app ficar enxuto. Não trazer de volta sem pedido.
- **Criação de imagem / Studio** (a "aba do estúdio" e o "Criar arte"): gerar artes no próprio app. O Matheus citou uma ferramenta chamada "Painton" para isso. **Confirmar o nome e o que ela é** antes de planejar. Pontos a resolver: custo por imagem, onde guardar (o plano gratuito não tem Storage; criativo em base64 no Firestore pesa), chave da API fora do código (repositório público) e fluxo com o Canva, onde a arte final é feita hoje.
- **Creators:** a área de criadores/influenciadores que saiu. Antes de voltar, definir o que ela resolve: cadastro de creators, campanhas com creators, aprovação de roteiro?
- **Sugerir melhoria com IA** (botões que reescreviam campos): saiu porque a IA no app ficou só para copy e texto. Se voltar, pelo mesmo caminho do "✨ Criar copy" (montar o pedido em `ia.js` e colar na IA da pessoa), sem chamar IA pelo app.
- **Importações centrais** (vários clientes de uma vez nos Ajustes): saíram. Hoje só o briefing na marca e o planejamento no Calendário.

## Sugestões novas (do Claude)

- **Relatório mensal automático para o cliente:** no começo do mês, o Apps Script monta o resumo do mês anterior (posts publicados, resultados da Meta) e avisa a equipe para revisar e mandar. Hoje o PDF é manual.
- **Modelos de planejamento:** salvar a estrutura de um mês que funcionou (dias, formatos, pilares) e aplicar em outro cliente ou mês, além do "Preencher dias fixos".
- **Equilíbrio de pilares no planejamento:** avisar quando o mês fica com um pilar só (o calendário já mostra a contagem; falta o alerta na hora de planejar).
- **Exemplos de copy melhores:** marcar quais posts performaram bem (pelos resultados da Meta) e usar esses como exemplo no pedido de copy, em vez de só os aprovados.
- **Entrada de cliente novo:** uma rotina de boas-vindas (briefing, acessos, escopo, primeiro planejamento) que cria as tarefas sozinha quando o cliente é cadastrado.
- **Horas por cliente:** registrar tempo nas tarefas para ver se a mensalidade cobre o trabalho (só admin, junto do Financeiro).
- **Aprovação em um só lugar:** quando o cliente tem acesso ao portal, o link de aprovação pode levar direto para o portal, para ele não ter dois caminhos.

## Pendências de configuração (fora do código)

- Domínio `sejahyper.com.br`: conectado em 16/12/2026. Conferir o endereço novo no app da Meta e salvar de novo os e-mails automáticos em Ajustes.
- Janeiro de 2027: trocar o selo "fim de ano" da campanha na tela Site; a campanha sai sozinha depois de 31/01.

- Dar à conta de serviço do GitHub os papéis "Administrador do Firebase Rules" e "Consumidor do Service Usage", para o deploy publicar as regras sozinho (hoje as regras são coladas no console).
- Confirmar qual banco do Firestore está em uso (`(default)` aparece em Ajustes → Backup).
- Atualizar o Apps Script com a versão de `docs/email/Codigo.gs` quando ele mudar (última mudança: 16/12/2026, aviso de lead novo por e-mail).
- Contrato 2027: validar a minuta com um advogado de contratos empresariais (rescisão flexível, renovação sem automático, portfólio por autorização, anexos por serviço). Se o modelo foi salvo antes em Financeiro → Configurar, clicar "Voltar ao padrão" para usar o novo. Colar as regras novas (cópias assinadas não mudam).
- Meta: `ads_read` na configuração do Login para Empresas (feito pelo Matheus em 26/11/2026).

## Feito

- 16/12/2026 (Hoje): números do Hoje levam à lista; post mostra só a etapa; lead parado há 2 dias é lembrado uma vez.

- 16/12/2026 (layout): Hyper Studio compacto no computador (80%, com opção Médio e Grande em Minha conta); textos que vazavam; singular e plural certos; aviso de lead some ao ver e aparece na hora com o app aberto; Pendências mostra só o que tem algo esperando.

- 16/12/2026 (check-up): janelas com texto perguntam antes de fechar; post em abas (Post, Texto, Tarefa); mudar o nome em Minha conta leva junto tarefas, compromissos e rotinas; mensalidades do mês criadas ao abrir o app; Hoje curto, alvos e letras maiores no celular; portal com legenda editável na revisão (regra nova de `respostaCliente`: colar no console); landing com clientes, depoimentos e quem faz, puxados do Studio.

- 16/12/2026: formulário de contato na landing e tela Leads no Studio (precisa colar o `docs/email/Codigo.gs` novo no Apps Script para o aviso por e-mail).
- 16/12/2026: landing page da Hyper na raiz, Hyper Studio em `/studio` (endereços antigos redirecionam) e tela Site em Administração para editar a landing.

- 14/12/2026: juntar semanas no Produzir semana (férias) e "+ Novo → Material para aprovação" (link com posts do app e material feito fora).

- 11/12/2026 (tráfego): campanhas e criativos nos Relatórios (comparação, selos, meta de custo), "✨ Analisar com IA" (gestor de tráfego), anúncios do nicho (Biblioteca de Anúncios) e manutenção que se preenche sozinha com a fotografia dos números.

- 09/12/2026: "Enviar para aprovação" à vista: no topo do Produzir semana (posts produzidos + roteiros prontos), em cada post (link só dele) e no cabeçalho do calendário.

- 30/11/2026: 🗑 para excluir qualquer pendência (respostas, propostas, orçamentos sem retorno, pedidos de acesso, agenda).

- 30/11/2026 (UX do comercial): proposta por link com aceite e autorização de portfólio pelo cliente; respostas e orçamentos sem retorno em Pendências; quadros de Orçamentos filtram; Contrato na linha dos aprovados; modelos de orçamento; busca para adicionar serviço; serviços salvos sozinhos ao sair; explicação de "a partir de" e custos de terceiros na proposta.

- 30/11/2026: duplicar orçamento (lista e janela); serviços inativos recolhidos, com "Excluir os inativos".

- 30/11/2026 (contrato 2027): minuta nova; escopo detalhado vindo do orçamento; Anexo I com blocos por serviço (tráfego, conteúdo, audiovisual, influência, sites, automação, consultoria), autorização de portfólio e condições da negociação; situação do contrato (gerado → assinado → ativo…) e cópia assinada que não muda.

- 11/2026: IA só para copy; datas comemorativas por marca; campanhas; escopo; importação de briefing na marca.
- 26/11/2026 (PR #45, revisão): criativos lidos por id do post (sem baixar as imagens do cliente inteiro); importação do planejamento sem duplicar; aba Marca em quadros; etiqueta com ✕ para cada filtro; aviso no portal no lugar da arte apagada; números de anúncios da Meta.
- 26/11/2026 (PR #45): importação de planejamento; Ajustes recolhíveis; faxina das imagens de posts publicados (7 dias); + Novo no Hoje e no celular; filtros de Tarefas; cadastro na aba Marca; ficha enxuta; Relatórios no menu com resultados da Meta; Tráfego pago em Beta.
