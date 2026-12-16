// Testes de tela: abrem o app com o Firebase em memória (testes/mocks) e passam pelas telas principais.
//   npm run test:telas
import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const MOCKS = { "firebase-app.js": "firebase-app.js", "firebase-auth.js": "firebase-auth.js", "firebase-firestore.js": "firebase-firestore.js", "firebase-firestore-lite.js": "firebase-firestore.js" };
const pasta = fileURLToPath(new URL("./mocks/", import.meta.url));

const hoje = new Date();
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const dia = (n) => iso(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n));
const MES = dia(0).slice(0, 7);

// Banco de exemplo (dados fictícios). A conta logada (uid "hyper") é a dona do espaço.
const E = "espacos/hyper";
const BANCO = {
  [E.split("/")[0]]: { hyper: { dono: "hyper" } },
  [`${E}/clientes`]: {
    grupo: { nome: "Grupo Exemplo", ativo: true, paleta: ["#16626A"], cor: "#16626A", servicos: ["Social media"] },
    loja: { nome: "Loja Exemplo", ativo: true, paleta: ["#C98A00"], cor: "#C98A00", tomDeVoz: "Leve e direto" }
  },
  [`${E}/contratos`]: { grupo: { clienteId: "grupo", mensalidade: 2000, diaVencimento: 10 } },
  [`${E}/tarefas`]: {
    t1: { titulo: "Revisar campanhas", tipo: "Tráfego pago", clienteId: "grupo", status: "a_fazer", prazo: dia(0), checklist: [] },
    t2: { titulo: "Roteiro do reels", tipo: "Roteiro", clienteId: "loja", status: "andamento", prazo: dia(2), checklist: [] },
    p1: { titulo: "Promo da semana", tipo: "Conteúdo", clienteId: "loja", status: "concluido", statusConteudo: "ideia", formato: "Estático", rede: "Instagram", dataPublicacao: dia(1), prazo: dia(0), checklist: [] },
    velha: { titulo: "Entrega antiga", tipo: "Outro", clienteId: "grupo", status: "concluido", concluidoEm: dia(-200), prazo: dia(-200), checklist: [] }
  }
};

async function abrir(page, { usuario, membros, semMenu = false, extra = null } = {}) {
  const erros = [];
  if (usuario) await page.addInitScript((u) => { window.__usuario = u; }, usuario);
  page.on("pageerror", (e) => erros.push(String(e)));
  await rotearMocks(page);
  return abrirDepois(page, { membros, semMenu, erros, extra });
}

/** Janela do post: troca de aba (Post, Texto ou Tarefa). */
const abaPost = (page, nome) => page.locator(".modal").last().locator(".abas-form").getByRole("tab", { name: nome }).click();

async function rotearMocks(page) {
  await page.route("**/*", (route) => {
    const nome = route.request().url().split("/").pop();
    if (MOCKS[nome] && route.request().url().includes("gstatic")) return route.fulfill({ path: pasta + MOCKS[nome], contentType: "application/javascript" });
    if (route.request().url().includes("fonts.g")) return route.abort();
    return route.continue();
  });
}

async function abrirDepois(page, { membros, semMenu, erros, extra = null }) {
  const banco = { ...BANCO, ...(membros ? { [`${E}/membros`]: membros } : {}) };
  // extra: coleções a mais ou a juntar (ex.: { tarefas: {...} })
  for (const [col, docs] of Object.entries(extra || {})) banco[`${E}/${col}`] = { ...(banco[`${E}/${col}`] || {}), ...docs };
  await page.addInitScript((b) => { if (!localStorage.getItem("fake-fs-store")) localStorage.setItem("fake-fs-store", JSON.stringify(b)); }, banco);
  await page.goto("/studio/");
  if (semMenu) await page.waitForTimeout(500);
  else await expect(page.locator("#menu")).toContainText("Hoje");
  return erros;
}

test("todas as telas abrem sem erro e o menu agrupa a administração", async ({ page }) => {
  const erros = await abrir(page);
  for (const rota of ["hoje", "tarefas", "calendario", "clientes", "trafego", "financeiro", "rotinas", "relatorios", "usuarios", "leads", "site", "config"]) {
    await page.goto(`/studio/#/${rota}`);
    await expect(page.locator("#conteudo h1").first()).toBeVisible();
  }
  await expect(page.locator(".menu-grupo summary")).toHaveText(/Administração/);
  await expect(page.locator("#menu > a")).toHaveCount(7); // Tarefas e Calendário são um item só; Relatórios no menu principal
  await expect(page.locator("#menu > a", { hasText: "Tráfego pago" }).locator(".menu-selo")).toHaveText("Beta");
  await expect(page.locator("#menu")).not.toContainText("Studio");
  for (const rota of ["lixeira"]) { await page.goto(`/studio/#/${rota}`); await expect(page.locator("#conteudo h1").first()).toBeVisible(); }
  expect(erros).toEqual([]);
});

test("ajustes automáticos: tipos novos, status do post e arquivo", async ({ page }) => {
  await abrir(page);
  await page.waitForTimeout(1500);
  const s = await page.evaluate(() => window.__store);
  expect(s["espacos/hyper/tarefas"].t2.tipo).toBe("Produção");
  expect(s["espacos/hyper/tarefas"].p1.statusConteudo).toBe("publicado");
  expect(s["espacos/hyper/tarefas"].velha).toBeUndefined();
  expect(s["espacos/hyper/tarefasArquivo"].velha.titulo).toBe("Entrega antiga");
});

test("busca rápida com Ctrl+K", async ({ page }) => {
  await abrir(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("loja");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/clientes\/loja/);
});

test("ficha do cliente: cadastro na aba Marca, contrato na janela; marcas com identidade própria", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/clientes/grupo");
  await expect(page.locator(".ficha-topo").getByRole("button", { name: /^Editar/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "Marca" }).click();
  await page.fill("#cadastro-segmento", "Varejo de teste");
  await page.locator(".cadastro-cliente").getByRole("button", { name: "Salvar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/clientes"].grupo.segmento)).toBe("Varejo de teste");
  await page.getByRole("button", { name: "Contrato, status e excluir…" }).click();
  const campos = await page.locator(".modal .campo > span").allTextContents();
  expect(campos).toContain("Mensalidade (R$)");
  expect(campos).not.toContain("Tom de voz da marca");
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Marca" }).click();
  await page.getByRole("button", { name: "+ Marca" }).click();
  await page.fill("#f-nome", "Marca Um");
  await page.click(".modal button[type=submit]");
  // virou grupo: a ficha abre direto na marca nova
  await expect(page).toHaveURL(/#\/clientes\/grupo\/marca\//);
  await expect(page.locator("#conteudo h1")).toHaveText("Marca Um");
  await page.getByRole("tab", { name: "Marca" }).click();
  await page.locator("details.quadro-marca[data-quadro=ia] > summary").click();
  await page.fill("#marca-tomDeVoz", "Técnico e acolhedor");
  await page.locator(".campo-marca", { has: page.locator("#marca-tomDeVoz") }).getByRole("button", { name: "Salvar" }).click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/marcas"] || {}).find((m) => m.nome === "Marca Um")?.tomDeVoz)).toBe("Técnico e acolhedor");
});

test("juntar clientes como marcas", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/clientes/grupo");
  await page.getByRole("tab", { name: "Marca" }).click();
  await page.getByRole("button", { name: /Juntar outros clientes/ }).click();
  await page.check(".modal input[value=loja]");
  await page.locator(".modal").getByRole("button", { name: "Juntar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/marcas"]?.["m-loja"]?.tomDeVoz)).toBe("Leve e direto");
  const s = await page.evaluate(() => window.__store);
  expect(s["espacos/hyper/clientes"].loja.ativo).toBe(false);
  expect(s["espacos/hyper/tarefas"].p1).toMatchObject({ clienteId: "grupo", marcaId: "m-loja" });
});

test("post com marca, status único, planejar no calendário e sem geração de imagem", async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => { const db = await import("/studio/js/db.js"); await db.salvarComId("marcas", "mx", { nome: "Marca X", clienteId: "grupo", ativo: true, paleta: ["#B4415A"] }); });
  await page.goto("/studio/#/calendario/grupo");
  await page.getByRole("button", { name: /\+ Novo/ }).click();
  await page.getByRole("menuitem", { name: /Post/ }).click();
  await page.fill("#f-titulo", "Post da marca X");
  await page.selectOption("#f-marcaId", { label: "Marca X" });
  await page.locator("#f-statusConteudo").getByRole("radio", { name: "Em aprovação" }).click();
  await expect(page.locator("#f-statusConteudo .escolha.ativo")).toHaveText("Em aprovação");
  await expect(page.locator("#f-status")).toBeHidden();
  await page.click(".modal button[type=submit]");
  const post = await page.evaluate(() => Object.entries(window.__store["espacos/hyper/tarefas"]).find(([, t]) => t.titulo === "Post da marca X"));
  expect(post[1]).toMatchObject({ marcaId: "mx", statusConteudo: "aprovacao", status: "andamento" });

  const prompt = await page.evaluate(async (id) => { const ia = await import("/studio/js/ia.js"); const db = await import("/studio/js/db.js"); const t = db.porId("tarefas", id); return ia.montarPedido("copy", { clienteId: t.clienteId, marcaId: t.marcaId, post: t }); }, post[0]);
  expect(prompt).toContain("Nome: Marca X (do grupo Grupo Exemplo)");

  await page.getByRole("button", { name: /Ações do mês/ }).click();
  await page.getByRole("menuitem", { name: /Planejar mês/ }).click();
  await expect(page).toHaveURL(new RegExp(`#/calendario/grupo/${MES}/planejar`));
  await expect(page.locator("#conteudo h1")).toContainText("Planejamento");

  // O Criar (imagem + Canva) e o Studio saíram: os endereços antigos só levam ao calendário
  for (const antigo of [`/studio/#/criar/${post[0]}`, "/studio/#/studio"]) {
    await page.goto(antigo);
    await expect(page).toHaveURL(/#\/calendario/);
  }
  await expect(page.locator(".criar-modal")).toHaveCount(0);
  await page.evaluate(async (id) => { const c = await import("/studio/js/views/componentes.js"); const db = await import("/studio/js/db.js"); c.abrirTarefa(db.porId("tarefas", id)); }, post[0]);
  await expect(page.locator(".modal").last()).toContainText("Anexar criativo final");
  await expect(page.locator(".modal").last()).not.toContainText("Criar arte");
});

test("cobrança: concluir marca a mensalidade como paga e o desfazer volta", async ({ page }) => {
  await abrir(page);
  const id = `rec-r1-${MES}-10`;
  await page.evaluate(async ({ id, mes }) => {
    const r = await import("/studio/js/recorrencias.js");
    const db = await import("/studio/js/db.js");
    await r.garantirMensalidade("grupo", mes);
    await db.salvarComId("tarefas", id, { titulo: "Cobrar", tipo: "Financeiro / Comercial", clienteId: "grupo", prazo: `${mes}-10`, status: "a_fazer", rotina: "cobranca", lancamentoId: `mens-grupo-${mes}`, checklist: [] });
  }, { id, mes: MES });
  await page.goto("/studio/#/tarefas");
  await page.evaluate(async (id) => { const c = await import("/studio/js/views/componentes.js"); const db = await import("/studio/js/db.js"); await c.alternarConcluida(db.porId("tarefas", id)); }, id);
  await expect.poll(() => page.evaluate((mes) => window.__store["espacos/hyper/financeiro"][`mens-grupo-${mes}`].status, MES)).toBe("pago");
  await page.locator(".aviso .desfazer").click();
  await expect.poll(() => page.evaluate((mes) => window.__store["espacos/hyper/financeiro"][`mens-grupo-${mes}`].status, MES)).toBe("pendente");
  await expect.poll(() => page.evaluate((id) => window.__store["espacos/hyper/tarefas"][id].status, id)).toBe("a_fazer");
});

test("usuário básico não vê valores nem a administração", async ({ page }) => {
  const erros = await abrir(page, {
    usuario: { uid: "bia", displayName: "Bia", email: "bia@x.com" },
    membros: { bia: { nome: "Bia", papel: "basico", permissoes: [], status: "ativo" } }
  });
  await expect(page.locator("#menu")).not.toContainText("Administração");
  await expect(page.locator("#menu")).not.toContainText("Financeiro");
  await page.goto("/studio/#/clientes");
  await expect(page.locator("#conteudo h1")).toHaveText("Clientes");
  await expect(page.locator("#conteudo")).not.toContainText("R$");
  expect(erros).toEqual([]);
});

test("menu do usuário: Minha conta com nome, acesso e conexões", async ({ page }) => {
  await abrir(page);
  await page.locator("#btn-usuario").click();
  await page.locator("#menu-usuario").getByText("Minha conta").click();
  await expect(page.locator("#conteudo h1")).toHaveText("Minha conta");
  await expect(page.locator("#conteudo")).toContainText("Google Agenda");
  await page.fill("#conta-nome", "Hyper Agência");
  await page.getByRole("button", { name: "Salvar nome" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/membros"]?.hyper?.nome)).toBe("Hyper Agência");
  await expect(page.locator("#btn-usuario")).toContainText("Hyper Agência");
  await page.fill("#conta-email-agenda", "Pessoal@iCloud.com");
  await page.getByRole("button", { name: "Salvar e-mail da agenda" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/membros"]?.hyper?.emailAgenda)).toBe("pessoal@icloud.com");
});

test("administrador adiciona usuário por e-mail e ele entra já liberado, só com os clientes escolhidos", async ({ browser }) => {
  const admin = await browser.newPage();
  await abrir(admin, { membros: { hyper: { nome: "Hyper", email: "hyperestrategiadigital@gmail.com", papel: "admin", permissoes: ["conteudo", "trafego", "financeiro"], status: "ativo" } } });
  await admin.goto("/studio/#/usuarios");
  await admin.getByRole("button", { name: "+ Adicionar usuário" }).click();
  await admin.fill("#f-nome", "Luísa");
  await admin.fill("#f-email", "Luisa@Exemplo.com");
  await admin.locator(".modal .chip-check", { hasText: "Conteúdo" }).locator("input").check();
  await admin.locator(".modal select[aria-label=Clientes]").selectOption("alguns");
  await admin.locator(".modal .lista-clientes-acesso:visible .chip-check", { hasText: "Loja Exemplo" }).locator("input").check();
  await admin.click(".modal button[type=submit]");
  await expect(admin.locator("#conteudo")).toContainText("Convites aguardando");
  const banco = await admin.evaluate(() => localStorage.getItem("fake-fs-store"));
  expect(JSON.parse(banco)["espacos/hyper/convites"]["luisa@exemplo.com"]).toMatchObject({ permissoes: ["conteudo"], acessoClientes: "alguns", clientes: ["loja"] });

  // A Luísa entra pela primeira vez (outro navegador, mesmo banco)
  const ctx = await browser.newContext();
  const luisa = await ctx.newPage();
  await luisa.addInitScript((b) => localStorage.setItem("fake-fs-store", b), banco);
  await abrir(luisa, { usuario: { uid: "luisa", displayName: "Luísa", email: "luisa@exemplo.com" } });
  await expect(luisa.locator(".aviso")).toContainText("Bem-vindo");
  const s = await luisa.evaluate(() => window.__store);
  expect(s["espacos/hyper/membros"].luisa).toMatchObject({ status: "ativo", acessoClientes: "alguns", clientes: ["loja"] });
  expect(s["espacos/hyper/convites"]["luisa@exemplo.com"]).toBeUndefined();
  await luisa.goto("/studio/#/clientes");
  await expect(luisa.locator("#conteudo")).toContainText("Loja Exemplo");
  await expect(luisa.locator("#conteudo")).not.toContainText("Grupo Exemplo");
  await luisa.goto("/studio/#/tarefas");
  await expect(luisa.locator("#conteudo")).not.toContainText("Revisar campanhas");
  await ctx.close();
});

test("primeiro acesso sem convite: pede acesso e o administrador libera", async ({ browser }) => {
  const ctx = await browser.newContext();
  const novo = await ctx.newPage();
  await abrir(novo, { usuario: { uid: "matheus", displayName: "Matheus", email: "matheus@exemplo.com" }, semMenu: true });
  await expect(novo.locator("#conteudo h1")).toContainText("Bem-vindo ao Hyper Studio");
  await novo.locator(".chip-check", { hasText: "Administração" }).locator("input").check();
  await novo.fill("#acesso-clientes", "todos");
  await novo.getByRole("button", { name: "Pedir acesso" }).click();
  await expect(novo.locator("#conteudo h1")).toContainText("Pedido enviado");
  const banco = await novo.evaluate(() => localStorage.getItem("fake-fs-store"));
  expect(JSON.parse(banco)["espacos/hyper/membros"].matheus).toMatchObject({ status: "pendente", pedido: { admin: true } });
  await ctx.close();

  const ctx2 = await browser.newContext();
  const admin = await ctx2.newPage();
  await admin.addInitScript((b) => localStorage.setItem("fake-fs-store", b), banco);
  await abrir(admin);
  await admin.goto("/studio/#/usuarios");
  const cartao = admin.locator(".cartao-membro", { hasText: "Matheus" });
  await expect(cartao).toContainText("Aguardando liberação");
  await cartao.locator(".tipo-acesso label", { hasText: "Administrador" }).locator("input").check();
  await cartao.getByRole("button", { name: "Liberar acesso" }).click();
  await expect.poll(() => admin.evaluate(() => window.__store["espacos/hyper/membros"].matheus)).toMatchObject({ status: "ativo", papel: "admin", pedido: null });
  await ctx2.close();
});

test("Hoje pessoal, primeiros passos e carga da equipe", async ({ page }) => {
  const erros = await abrir(page);
  await expect(page.getByRole("tab", { name: "Minhas" })).toBeVisible();
  await page.getByRole("tab", { name: "Equipe" }).click();
  await expect(page.locator("#conteudo")).toContainText("Revisar campanhas");
  await expect(page.locator(".primeiros-passos")).toContainText("Primeiros passos");
  await page.goto("/studio/#/tarefas");
  await page.getByRole("tab", { name: "☺ Equipe" }).click();
  await expect(page.locator(".tabela-carga")).toBeVisible();
  expect(erros).toEqual([]);
});

test("excluir vai para a lixeira e o administrador restaura", async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => { const db = await import("/studio/js/db.js"); await db.excluir("tarefas", "t1"); });
  await expect.poll(() => page.evaluate(() => Object.entries(window.__store["espacos/hyper/lixeira"] || {}).find(([k]) => k.startsWith("tarefas__t1__"))?.[1]?.titulo)).toBe("Revisar campanhas");
  await page.goto("/studio/#/lixeira");
  await page.locator(".linha-tabela", { hasText: "Revisar campanhas" }).getByRole("button", { name: "Restaurar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].t1?.titulo)).toBe("Revisar campanhas");
});

test("comentário com @menção e histórico na tarefa", async ({ page }) => {
  await abrir(page, { membros: {
    hyper: { nome: "Hyper", email: "hyper@x.com", papel: "admin", permissoes: [], status: "ativo" },
    bia: { nome: "Bia Souza", email: "bia@x.com", papel: "basico", permissoes: [], status: "ativo" } } });
  await page.evaluate(async () => { const c = await import("/studio/js/views/componentes.js"); const db = await import("/studio/js/db.js"); c.abrirTarefa(db.porId("tarefas", "t1")); });
  await page.locator(".secao-atividade textarea").fill("Pode revisar, @Bia?");
  await page.getByRole("button", { name: "Comentar" }).click();
  await expect(page.locator(".comentario")).toContainText("Pode revisar, @Bia?");
  const ativ = await page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas/t1/atividade"] || {}));
  expect(ativ[0]).toMatchObject({ tipo: "comentario", mencoes: ["Bia Souza"] });
  await page.fill("#f-prazo", "2030-01-10");
  await page.click(".modal button[type=submit]");
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas/t1/atividade"]).some((a) => a.tipo === "mudanca" && a.texto.includes("prazo")))).toBe(true);
});

test("aprovação do cliente por link: o cliente aprova e o post muda de etapa", async ({ page, context }) => {
  await abrir(page);
  await page.evaluate(async () => { const db = await import("/studio/js/db.js"); await db.salvarComId("tarefas", "p2", { titulo: "Post para aprovar", tipo: "Conteúdo", clienteId: "grupo", formato: "Vídeo", rede: "Instagram", dataPublicacao: new Date().toISOString().slice(0, 10), statusConteudo: "producao", status: "andamento", checklist: [] }); });
  await page.evaluate(async () => { const a = await import("/studio/js/aprovacoes.js"); await a.gerarLinkAprovacao("grupo", new Date().toISOString().slice(0, 7)); });
  const link = await page.locator(".modal input[readonly]").inputValue();
  expect(link).toMatch(/aprovar\.html\?t=[a-f0-9]{32}$/);
  const cliente = await context.newPage();
  await rotearMocks(cliente);
  await cliente.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(cliente.locator("article.aprov-post", { hasText: "Post para aprovar" })).toBeVisible();
  await cliente.fill("#aprov-nome", "Dona do Grupo");
  await cliente.locator("article.aprov-post", { hasText: "Post para aprovar" }).getByRole("button", { name: "Aprovar" }).click();
  await expect(cliente.locator("article.aprov-post", { hasText: "Post para aprovar" })).toContainText("Aprovado");
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].p2.statusConteudo), { timeout: 10000 }).toBe("aprovado");
});

test("aprovação por link: o cliente edita a legenda ou pede revisão; a equipe vê no Hoje e decide", async ({ page, context }) => {
  await abrir(page);
  const hoje = new Date().toISOString().slice(0, 10);
  await page.evaluate(async (hoje) => {
    const db = await import("/studio/js/db.js");
    await db.salvarComId("tarefas", "pe", { titulo: "Post para editar", tipo: "Conteúdo", clienteId: "grupo", formato: "Estático", rede: "Instagram", dataPublicacao: hoje, statusConteudo: "producao", status: "andamento", copy: "Legenda da equipe", checklist: [] });
    await db.salvarComId("tarefas", "pr", { titulo: "Post para revisar", tipo: "Conteúdo", clienteId: "grupo", formato: "Estático", rede: "Instagram", dataPublicacao: hoje, statusConteudo: "producao", status: "andamento", copy: "Outra legenda", checklist: [] });
  }, hoje);
  await page.evaluate(async () => { const a = await import("/studio/js/aprovacoes.js"); await a.gerarLinkAprovacao("grupo", new Date().toISOString().slice(0, 7)); });
  const link = await page.locator(".modal input[readonly]").inputValue();
  // Sem imagem no post: a página nem busca (só quem tem temArte)
  expect(await page.evaluate((t) => window.__store["espacos/hyper/aprovacoes"][t].posts.every((p) => p.temArte === false), link.split("t=")[1])).toBe(true);
  const cliente = await context.newPage();
  await rotearMocks(cliente);
  await cliente.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await cliente.fill("#aprov-nome", "Dona do Grupo");
  // 1) Só edita a legenda: aprovado com o texto dela
  const editar = cliente.locator("article.aprov-post", { hasText: "Post para editar" });
  await editar.getByRole("button", { name: "Pedir revisão" }).click();
  await expect(editar.getByLabel("Legenda")).toHaveValue("Legenda da equipe");
  await editar.getByLabel("Legenda").fill("Legenda do jeito da cliente");
  await editar.getByRole("button", { name: "Enviar revisão" }).click();
  await expect(editar).toContainText("Aprovado com a sua legenda");
  await expect(editar).toContainText("Legenda do jeito da cliente");
  // 2) Sem editar nem escrever: pede um dos dois
  const revisar = cliente.locator("article.aprov-post", { hasText: "Post para revisar" });
  await revisar.getByRole("button", { name: "Pedir revisão" }).click();
  await revisar.getByRole("button", { name: "Enviar revisão" }).click();
  await expect(cliente.locator(".aviso")).toContainText("Edite a legenda ou conte o que você quer mudar");
  await revisar.getByPlaceholder(/Quer mudar mais alguma coisa/).fill("Trocar a foto por uma da fachada");
  await revisar.getByRole("button", { name: "Enviar revisão" }).click();
  await expect(revisar).toContainText("Revisão pedida");
  // No app: as etapas mudam, mas a legenda dela NÃO troca a nossa sozinha: fica pendente para a equipe ver
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pe.statusConteudo), { timeout: 10000 }).toBe("aprovado");
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pr.ajusteCliente)).toBe("Trocar a foto por uma da fachada");
  expect(await page.evaluate(() => window.__store["espacos/hyper/tarefas"].pe.copy)).toBe("Legenda da equipe");
  // Quadro "Pendências" no Hoje e número no menu
  await page.goto("/studio/#/hoje");
  await expect(page.locator("#menu > a", { hasText: "Hoje" }).locator(".menu-contador")).toHaveText("2");
  const quadro = page.locator(".numero-pendencias");
  await expect(quadro.locator("strong")).toHaveText("2");
  await expect(quadro).toContainText("2 respostas de cliente");
  await quadro.click();
  const janela = page.locator(".modal").last();
  await expect(janela.locator(".item-resposta")).toHaveCount(2);
  const editado = janela.locator(".item-resposta", { hasText: "Post para editar" });
  await expect(editado.locator(".comparar-legendas")).toContainText("Legenda da equipe");
  await expect(editado.locator(".comparar-legendas")).toContainText("Legenda do jeito da cliente");
  await editado.getByRole("button", { name: "Usar a do cliente" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pe.copy)).toBe("Legenda do jeito da cliente");
  await expect(janela.locator(".item-resposta")).toHaveCount(1);
  await expect(janela.locator(".item-resposta")).toContainText("Trocar a foto por uma da fachada");
  // 🗑 exclui a pendência; "Desfazer" traz de volta
  await janela.getByRole("button", { name: "Excluir pendência: Post para revisar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pr.respostaCliente ?? null)).toBe(null);
  await page.locator(".aviso").getByRole("button", { name: /Desfazer/ }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pr.respostaCliente?.status)).toBe("ajuste");
  await page.keyboard.press("Escape");
  // No post: a resposta aparece no topo, com o botão para dar como vista
  await page.evaluate(async () => { const c = await import("/studio/js/views/componentes.js"); const db = await import("/studio/js/db.js"); c.abrirTarefa(db.porId("tarefas", "pr")); });
  await expect(page.locator(".modal .resposta-cliente")).toContainText("Pediu revisão");
  await page.locator(".modal .resposta-cliente").getByRole("button", { name: "Ok, visto" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pr.respostaCliente ?? null)).toBe(null);
  const historico = await page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas/pe/atividade"] || {}).map((a) => a.texto).join("\n"));
  expect(historico).toContain("Legenda anterior:\nLegenda da equipe");
});

test("resultados sem a Meta ligada mostram o caminho (em Relatórios, com o cliente)", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/relatorios/grupo");
  await expect(page.locator(".resultados-cliente")).toContainText("ainda não foram ligados");
});

test("juntar cliente solto numa marca de mesmo nome não duplica a marca", async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => { const db = await import("/studio/js/db.js"); await db.salvarComId("marcas", "m-loja-ja", { clienteId: "grupo", nome: "Loja Exemplo", ativo: true, paleta: [] }); });
  await page.goto("/studio/#/clientes/grupo");
  await page.getByRole("button", { name: /Juntar outros clientes/ }).click();
  await page.check(".modal input[value=loja]");
  await page.locator(".modal").getByRole("button", { name: "Juntar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/clientes"].loja.ativo)).toBe(false);
  const s = await page.evaluate(() => window.__store);
  expect(Object.values(s["espacos/hyper/marcas"]).filter((m) => m.nome === "Loja Exemplo")).toHaveLength(1);
  expect(s["espacos/hyper/marcas"]["m-loja-ja"].tomDeVoz).toBe("Leve e direto");
  expect(s["espacos/hyper/tarefas"].p1.marcaId).toBe("m-loja-ja");
});

test("tarefas e calendário são uma tela só: tarefas aparecem no calendário e as visões trocam", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 900 });
  const erros = await abrir(page);
  await expect(page.locator("#menu > a", { hasText: "Tarefas" })).toHaveCount(1);
  await page.goto("/studio/#/calendario");
  await expect(page.getByRole("tab", { name: "▦ Calendário" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".chip-tarefa", { hasText: "Revisar campanhas" })).toBeVisible();
  await page.getByRole("tab", { name: "☰ Lista" }).click();
  await expect(page).toHaveURL(/#\/tarefas$/);
  await expect(page.getByRole("tab", { name: "☰ Lista" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#menu a.ativo")).toHaveText(/Tarefas/);
  await page.getByRole("tab", { name: "▦ Calendário" }).click();
  await expect(page).toHaveURL(/#\/calendario$/);
  expect(erros).toEqual([]);
});

test("separar uma marca do grupo devolve o cliente com os posts dele", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/clientes/grupo");
  await page.getByRole("tab", { name: "Marca" }).click();
  await page.getByRole("button", { name: /Juntar outros clientes/ }).click();
  await page.check(".modal input[value=loja]");
  await page.locator(".modal").getByRole("button", { name: "Juntar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].p1.marcaId)).toBe("m-loja");
  await page.locator(".cartao-marca", { hasText: "Loja Exemplo" }).click();
  await page.getByRole("tab", { name: "Marca" }).click();
  await page.getByRole("button", { name: "Separar em cliente próprio…" }).click();
  await page.locator(".modal").getByRole("button", { name: "Confirmar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/clientes"].loja.ativo)).toBe(true);
  const s = await page.evaluate(() => window.__store);
  expect(s["espacos/hyper/tarefas"].p1).toMatchObject({ clienteId: "loja", marcaId: "" });
  expect(s["espacos/hyper/tarefas"].t2.clienteId).toBe("loja");
  expect(s["espacos/hyper/marcas"]?.["m-loja"]).toBeUndefined();
  expect(s["espacos/hyper/clientes"].loja.tomDeVoz).toBe("Leve e direto");
});

test("passar tarefas para uma pessoa e responsável padrão sem a conta da Hyper", async ({ page }) => {
  await abrir(page, { membros: {
    hyper: { nome: "Hyper Estratégia Digital", email: "hyper@exemplo.com", papel: "admin", status: "ativo" },
    ana: { nome: "Ana", email: "ana@exemplo.com", papel: "basico", status: "ativo", permissoes: ["conteudo"] }
  } });
  await page.goto("/studio/#/usuarios");
  await page.selectOption("#passar-de", "*");
  await expect(page.locator("#passar-para option")).toHaveText(["Ana"]);
  await page.getByRole("button", { name: "Passar tarefas" }).click();
  await page.locator(".modal").getByRole("button", { name: "Confirmar" }).click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas"]).every((t) => t.responsavel === "Ana"))).toBe(true);
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefasArquivo"] || {}).every((t) => t.responsavel === "Ana" && !("arquivada" in t)))).toBe(true);
});

test("financeiro: mensalidade do mês entra sozinha e a aba Contratos mostra quanto cada cliente paga", async ({ page }) => {
  const erros = await abrir(page);
  await page.goto("/studio/#/financeiro");
  await expect.poll(() => page.evaluate((m) => window.__store["espacos/hyper/financeiro"]?.[`mens-grupo-${m}`]?.valor, MES)).toBe(2000);
  await page.getByRole("tab", { name: "Contratos" }).click();
  await expect(page.locator("#conteudo")).toContainText("Grupo Exemplo");
  await expect(page.locator("#conteudo")).toContainText("Sem valor de contrato (1)");
  expect(erros).toEqual([]);
});


test("valores por extenso e dia útil", async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(async () => {
    const c = await import("/studio/js/comercial.js");
    return [c.valorExtenso(800), c.valorExtenso(1221), c.valorExtenso(2310), c.valorExtenso(1200), c.valorExtenso(100), c.valorExtenso(1234.5), c.valorExtenso(1000000), c.valorExtenso(439.5), c.diaUtil("2026-12", 5)];
  });
  expect(r).toEqual(["oitocentos reais", "mil duzentos e vinte e um reais", "dois mil trezentos e dez reais", "mil e duzentos reais", "cem reais",
    "mil duzentos e trinta e quatro reais e cinquenta centavos", "um milhão de reais", "quatrocentos e trinta e nove reais e cinquenta centavos", "2026-12-07"]);
});

test("contrato: o administrador gera o contrato do cliente e os dados ficam guardados", async ({ page }) => {
  const erros = await abrir(page);
  await page.evaluate(async () => { const db = await import("/studio/js/db.js"); await db.salvarComId("config", "comercial", { contratada: { nome: "Fulano de Tal", documento: "CNPJ 00.000.000/0001-00", cidade: "Cidade/SP", foro: "Cidade/SP" } }); });
  await page.goto("/studio/#/financeiro/contratos");
  await page.locator(".linha-tabela", { hasText: "Grupo Exemplo" }).getByRole("button", { name: /contrato/i }).click();
  await page.fill("#f-contratante", "Empresa Exemplo LTDA");
  await page.fill("#f-documento", "CNPJ 11.111.111/0001-11");
  await page.locator(".chip-check", { hasText: "Gestão de tráfego pago" }).locator("input").check();
  await page.getByRole("button", { name: "Ver contrato" }).click();
  const texto = (await page.locator(".previa-contrato").inputValue()).replace(/\u00a0/g, " ");
  expect(texto).toContain("CONTRATANTE, EMPRESA EXEMPLO LTDA, registrada sob o CNPJ 11.111.111/0001-11, e, de outro lado");
  expect(texto).toContain("CONTRATADA, FULANO DE TAL, registrada sob o CNPJ 00.000.000/0001-00, resolvem");
  expect(texto).toContain("R$ 2.000,00 (dois mil reais)");
  expect(texto).toContain("(a) Manutenção e organização");
  expect(texto).toContain("6.11. O investimento em mídia");
  expect(texto).toMatch(/Item [IV]+ — TRÁFEGO PAGO/);
  expect(texto).toContain("ANEXO I — CONDIÇÕES ESPECÍFICAS");
  expect(texto).toContain("foro da comarca de Cidade/SP");
  const k = await page.evaluate(() => window.__store["espacos/hyper/contratos"].grupo);
  expect(k.dadosContrato).toMatchObject({ contratante: "Empresa Exemplo LTDA" });
  expect(k.status).toBe("gerado");
  expect(k.rascunho.texto).toContain("ANEXO I");
  expect(erros).toEqual([]);
});

test("contrato do orçamento: escopo detalhado, anexo só com os serviços contratados, portfólio e cópia assinada", async ({ page }) => {
  const erros = await abrir(page);
  await page.evaluate(async () => {
    const db = await import("/studio/js/db.js");
    await db.salvarComId("config", "comercial", { contratada: { nome: "Fulano de Tal", cidade: "Cidade/SP", foro: "Cidade/SP" } });
    const o = { para: "Loja Exemplo", clienteId: "loja", data: "2027-01-05", autorizaPortfolio: true, status: "aprovado", itens: [
      { nome: "Conteúdos estáticos completos", qtd: 4, preco: 50, tipo: "mensal", detalhes: ["Arte e legenda"], nota: "Até 2 rodadas de alteração." },
      { nome: "Captação de vídeo", qtd: 1, preco: 300, tipo: "unico", detalhes: [] },
      { nome: "Cachê de influenciador", qtd: 1, preco: 500, tipo: "unico", terceiro: "cliente", detalhes: [] }] };
    await db.salvarComId("orcamentos", "o9", o);
    (await import("/studio/js/views/comercial.js")).abrirOrcamentoNovo({ ...o, id: "o9" });
  });
  await expect(page.locator(".modal label", { hasText: "autorização para divulgar" }).locator("input")).toBeChecked();
  await page.getByRole("button", { name: "📄 Gerar contrato" }).click();
  await page.fill("#f-contratante", "Loja Exemplo LTDA");
  await page.fill("#f-representante", "Pessoa Fictícia");
  await expect(page.locator("#f-autorizaPortfolio")).toBeChecked();
  await page.fill("#f-condicoesEspeciais", "Primeiro mês com entrega reduzida.");
  await page.getByRole("button", { name: "Ver contrato" }).click();
  const texto = (await page.locator(".previa-contrato").inputValue()).replace(/\u00a0/g, " ");
  expect(texto).toContain("neste ato representada por Pessoa Fictícia");
  expect(texto).toContain("prestação de serviços de produção de conteúdo e gestão de redes sociais, produção audiovisual e marketing de influência");
  expect(texto).toContain("(a) Conteúdos estáticos completos — 4x por mês: R$ 200,00 por mês.\n• Arte e legenda\nObservação: Até 2 rodadas de alteração.");
  expect(texto).toContain("(c) Cachê de influenciador: R$ 500,00. Custo de terceiro pago diretamente pela CONTRATANTE");
  expect(texto).toContain("Item I — PRODUÇÃO DE CONTEÚDO E REDES SOCIAIS");
  expect(texto).toContain("Item II — PRODUÇÃO AUDIOVISUAL");
  expect(texto).toContain("Item III — MARKETING DE INFLUÊNCIA E TERCEIROS");
  expect(texto).toContain("A CONTRATANTE autoriza a CONTRATADA a divulgar");
  expect(texto).toContain("Primeiro mês com entrega reduzida.");
  expect(texto).toContain("Modelo de contrato 2027.1.");
  expect(texto).not.toContain("TRÁFEGO PAGO");
  expect(texto).not.toContain("6.11.");
  expect(texto).not.toContain("{{");
  // Ajuste feito na prévia fica no texto guardado
  await page.locator(".previa-contrato").fill(texto + "\n\nAjuste combinado na prévia.");
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/contratos"].loja.rascunho.texto)).toContain("Ajuste combinado na prévia.");
  // Marcar como assinado guarda a cópia do texto, que não muda mais
  await page.goto("/studio/#/financeiro/contratos");
  const linha = page.locator(".linha-tabela", { hasText: "Loja Exemplo" });
  await expect(linha.locator("select.status-contrato")).toHaveValue("gerado");
  await linha.locator("select.status-contrato").selectOption("assinado");
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/contratos"].loja.assinados || {}).length)).toBe(1);
  const k = await page.evaluate(() => window.__store["espacos/hyper/contratos"].loja);
  expect(k.status).toBe("assinado");
  expect(k.assinados[k.assinadoAtual]).toMatchObject({ versao: "2027.1", orcamentoId: "o9" });
  expect(k.assinados[k.assinadoAtual].texto).toContain("Ajuste combinado na prévia.");
  // Gerar de novo pergunta: ver o assinado ou fazer um novo
  await linha.getByRole("button", { name: "📄 Contrato" }).click();
  await page.getByRole("button", { name: "Ver o assinado" }).click();
  await expect(page.locator(".previa-contrato")).toHaveAttribute("readonly", "");
  await expect(page.locator(".previa-contrato")).toHaveValue(/Ajuste combinado na prévia/);
  // A proposta leva a autorização de portfólio
  const doc = await page.evaluate(async () => (await import("/studio/js/comercial.js")).documentoOrcamento({ para: "X", autorizaPortfolio: true, itens: [] }));
  expect(doc).toContain("Autorização de divulgação");
  expect(erros).toEqual([]);
});

test("orçamento: duplicar cria um rascunho igual para ajustar; serviços inativos recolhidos e excluídos de uma vez", async ({ page }) => {
  const erros = await abrir(page);
  await page.evaluate(async () => {
    const db = await import("/studio/js/db.js");
    await db.salvarComId("config", "comercial", { servicos: [
      { id: "s1", nome: "Serviço ativo", categoria: "Conteúdo", tipo: "mensal", preco: 100 },
      { id: "s2", nome: "Serviço velho A", categoria: "Conteúdo", tipo: "mensal", preco: 50, status: "inativo" },
      { id: "s3", nome: "Serviço velho B", categoria: "Conteúdo", tipo: "unico", preco: 70, status: "inativo" }] });
    await db.salvarComId("orcamentos", "o1", { para: "Cliente Fictício", titulo: "Lançamento + landing page", status: "aprovado", data: "2026-11-01",
      itens: [{ nome: "Serviço ativo", qtd: 1, preco: 100, tipo: "mensal", detalhes: ["Entrega"] }, { nome: "Landing page", qtd: 1, preco: 900, tipo: "unico", detalhes: [] }] });
  });
  await page.goto("/studio/#/financeiro/orcamentos");
  await page.getByRole("button", { name: "Duplicar o orçamento de Cliente Fictício" }).click();
  await expect(page.locator(".modal")).toContainText("Lançamento + landing page (cópia)");
  await page.locator(".item-orcamento", { has: page.locator("input[value='Landing page']") }).getByRole("button", { name: "Remover item" }).click();
  await page.locator(".modal").getByRole("button", { name: "Salvar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Object.keys(window.__store["espacos/hyper/orcamentos"]).length)).toBe(2);
  const [orig, copia] = await page.evaluate(() => { const o = window.__store["espacos/hyper/orcamentos"]; return [o.o1, Object.entries(o).find(([k]) => k !== "o1")[1]]; });
  expect(orig.itens).toHaveLength(2);
  expect(copia).toMatchObject({ para: "Cliente Fictício", status: "rascunho", titulo: "Lançamento + landing page (cópia)" });
  expect(copia.itens.map((i) => i.nome)).toEqual(["Serviço ativo"]);
  // Inativos recolhidos no fim; um botão exclui todos
  await page.goto("/studio/#/financeiro/configurar");
  const inativos = page.locator(".grupo-inativos");
  await expect(inativos.locator("> summary")).toContainText("Inativos (2)");
  await expect(inativos.getByText("Serviço velho A")).toBeHidden();
  await inativos.locator("> summary").click();
  await inativos.getByRole("button", { name: "Excluir os 2 inativos" }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/config"].comercial.servicos.map((x) => x.nome))).toEqual(["Serviço ativo"]);
  await expect(page.locator(".grupo-inativos")).toHaveCount(0);
  expect(erros).toEqual([]);
});

test("proposta por link: o cliente lê, autoriza o portfólio e aceita; a resposta vai para o orçamento e para Pendências", async ({ page, context }) => {
  const erros = await abrir(page);
  await page.evaluate(async () => {
    const db = await import("/studio/js/db.js");
    const o = { para: "Cliente Fictício", titulo: "Projeto de lançamento", status: "rascunho", data: new Date().toISOString().slice(0, 10), validade: 15, autorizaPortfolio: true,
      itens: [{ nome: "Material especial", qtd: 1, preco: 80, tipo: "unico", aPartir: true, detalhes: ["Peça principal"] }] };
    await db.salvarComId("orcamentos", "op", o);
    (await import("/studio/js/views/comercial.js")).abrirOrcamentoNovo({ ...o, id: "op" });
  });
  await page.getByRole("button", { name: "🔗 Link para o cliente" }).click();
  const link = await page.getByLabel("Link da proposta").inputValue();
  expect(link).toMatch(/proposta\.html\?t=[a-f0-9]{32}$/);
  const o1 = await page.evaluate(() => window.__store["espacos/hyper/orcamentos"].op);
  expect(o1.status).toBe("enviado");
  expect(o1.enviadoEm).toBeGreaterThan(0);
  // A fotografia não leva custos nem margem; a autorização é o cliente que marca
  const foto = await page.evaluate((t) => window.__store["espacos/hyper/propostas"][t], link.split("t=")[1]);
  expect(foto.html).toContain("Projeto de lançamento".toUpperCase());
  expect(foto.html).toContain("o valor mostrado é o inicial");
  expect(foto.html).not.toContain("Autorização de divulgação");
  expect(foto.html).not.toMatch(/margem/i);
  const cliente = await context.newPage();
  await rotearMocks(cliente);
  await cliente.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(cliente.locator("iframe.proposta-doc")).toBeVisible();
  await cliente.getByRole("button", { name: "Aceitar a proposta" }).click();
  await expect(cliente.locator(".aviso")).toContainText("Escreva seu nome");
  await cliente.fill("#proposta-nome", "Pessoa Fictícia");
  await cliente.locator("#proposta-portfolio").check();
  await cliente.getByRole("button", { name: "Aceitar a proposta" }).click();
  await expect(cliente.locator(".proposta-resposta")).toContainText("Proposta aceita");
  // Abrir de novo: mostra a resposta, sem botões
  await cliente.reload();
  await expect(cliente.locator(".proposta-resposta")).toContainText("Aceita por Pessoa Fictícia");
  await expect(cliente.getByRole("button", { name: "Aceitar a proposta" })).toHaveCount(0);
  // Volta para o orçamento e aparece em Pendências
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/orcamentos"].op.status), { timeout: 10000 }).toBe("aprovado");
  const o2 = await page.evaluate(() => window.__store["espacos/hyper/orcamentos"].op);
  expect(o2).toMatchObject({ autorizaPortfolio: true, aceitoPor: "Pessoa Fictícia", respostaProposta: { aceito: true, autorizaPortfolio: true, vistoEm: 0 } });
  await page.goto("/studio/#/hoje");
  const quadro = page.locator(".numero-pendencias");
  await expect(quadro).toContainText("1 proposta respondida");
  await quadro.click();
  const item = page.locator(".modal .pendencia-proposta", { hasText: "Projeto de lançamento" });
  await expect(item).toContainText("Aceita por Pessoa Fictícia");
  await expect(item).toContainText("autorizou o portfólio");
  await expect(item.getByRole("button", { name: "📄 Gerar contrato" })).toBeVisible();
  await item.getByRole("button", { name: "Ok, visto" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/orcamentos"].op.respostaProposta.vistoEm)).toBeGreaterThan(0);
  await expect(page.locator(".modal .pendencia-proposta")).toHaveCount(0);
  expect(erros).toEqual([]);
});

test("orçamentos: sem retorno em Pendências, filtro pelos quadros, modelos, busca de serviço e serviços salvos ao sair", async ({ page }) => {
  const erros = await abrir(page);
  const hoje = new Date().toISOString().slice(0, 10);
  await page.evaluate(async (hoje) => {
    const db = await import("/studio/js/db.js");
    await db.salvarComId("config", "comercial", { servicos: [
      { id: "s1", nome: "Planejamento mensal", categoria: "Estratégia", tipo: "mensal", preco: 150 },
      { id: "s2", nome: "Carrossel completo", categoria: "Conteúdo", tipo: "unico", unidade: "Conteúdo", preco: 90 }] });
    const item = [{ nome: "Planejamento mensal", qtd: 1, preco: 150, tipo: "mensal", detalhes: [] }];
    await db.salvarComId("orcamentos", "parado", { para: "Cliente Parado", titulo: "Proposta parada", status: "enviado", data: hoje, validade: 30, enviadoEm: Date.now() - 5 * 86400000, itens: item });
    await db.salvarComId("orcamentos", "ok", { para: "Cliente Aprovado", titulo: "Proposta aprovada", status: "aprovado", data: hoje, itens: item });
  }, hoje);
  // Sem retorno há 5 dias: aparece em Pendências; "Lembrar em 3 dias" tira por enquanto
  await page.goto("/studio/#/hoje");
  await page.locator(".numero-pendencias").click();
  const parado = page.locator(".modal .pendencia-proposta", { hasText: "Proposta parada" });
  await expect(parado).toContainText("Enviado há 5 dias, sem resposta");
  await parado.getByRole("button", { name: "Lembrar em 3 dias" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/orcamentos"].parado.lembrarEm)).toBeTruthy();
  await expect(page.locator(".modal .pendencia-proposta")).toHaveCount(0);
  await page.keyboard.press("Escape");
  // Quadros filtram; aprovado tem Contrato na linha
  await page.goto("/studio/#/financeiro/orcamentos");
  await page.locator(".resumo button", { hasText: "Aprovado" }).click();
  await expect(page.locator(".lista-orcamentos .linha-tabela")).toHaveCount(1);
  await expect(page.locator(".lista-orcamentos .linha-tabela")).toContainText("Cliente Aprovado");
  await expect(page.locator(".lista-orcamentos .linha-tabela").getByRole("button", { name: "📄 Contrato" })).toBeVisible();
  await page.getByRole("button", { name: "Mostrar todos" }).click();
  await expect(page.locator(".lista-orcamentos .linha-tabela")).toHaveCount(2);
  // Salvar como modelo e usar o modelo
  await page.locator(".linha-tabela", { hasText: "Cliente Aprovado" }).locator("strong").click();
  await page.getByRole("button", { name: "☆ Salvar como modelo" }).click();
  await expect(page.locator(".modelos-orcamento summary")).toContainText("Modelos de orçamento (1)");
  await expect(page.locator(".lista-orcamentos .linha-tabela", { hasText: "Proposta aprovada" })).toHaveCount(1);
  await page.locator(".modelos-orcamento summary").click();
  await page.locator(".modelos-orcamento").getByRole("button", { name: "Usar" }).click();
  await expect(page.locator(".modal input[placeholder='Nome da empresa ou pessoa']")).toHaveValue("");
  // Busca de serviço: digita e escolhe; no orçamento a partir do modelo, soma um item
  await page.getByLabel("Adicionar serviço").fill("Carrossel completo");
  await page.getByLabel("Adicionar serviço").dispatchEvent("change");
  await expect(page.locator(".item-orcamento")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Fechar sem salvar" }).click();
  const novo = await page.evaluate(() => Object.values(window.__store["espacos/hyper/orcamentos"]).find((o) => !o.modelo && o.titulo === "Proposta aprovada" && o.status === "rascunho"));
  expect(novo).toMatchObject({ para: "", modelo: false });
  // Orçamento novo: a busca troca o item inicial em vez de somar
  await page.getByRole("button", { name: "+ Orçamento" }).click();
  await page.getByLabel("Adicionar serviço").fill("Carrossel completo");
  await page.getByLabel("Adicionar serviço").dispatchEvent("change");
  await expect(page.locator(".item-orcamento")).toHaveCount(1);
  await expect(page.getByLabel("Preço (R$)").first()).toHaveValue("90");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Fechar sem salvar" }).click();
  // Serviços: mudou e saiu sem salvar → salva sozinho
  await page.goto("/studio/#/financeiro/configurar");
  const primeiro = page.locator(".item-config").first();
  await primeiro.locator("> summary").click();
  await primeiro.getByLabel("Nome", { exact: true }).fill("Planejamento estratégico mensal");
  await expect(page.locator(".aviso-nao-salvo")).toBeVisible();
  await page.goto("/studio/#/hoje");
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/config"].comercial.servicos.map((x) => x.nome))).toContain("Planejamento estratégico mensal");
  expect(erros).toEqual([]);
});

test("Pendências: o 🗑 exclui cada pendência (proposta respondida, orçamento sem retorno, pedido de acesso) sem apagar o orçamento", async ({ page }) => {
  const erros = await abrir(page);
  await page.evaluate(async () => {
    const db = await import("/studio/js/db.js");
    const item = [{ nome: "Serviço", qtd: 1, preco: 100, tipo: "unico", detalhes: [] }];
    await db.salvarComId("orcamentos", "teste", { para: "Cliente Teste", titulo: "Proposta de teste", status: "aprovado", data: "2026-11-01", itens: item,
      respostaProposta: { aceito: true, nome: "Fulano", em: Date.now(), vistoEm: 0 } });
    await db.salvarComId("orcamentos", "parado", { para: "Cliente Parado", titulo: "Proposta parada", status: "enviado", data: "2026-11-01", enviadoEm: Date.now() - 6 * 86400000, itens: item });
    await db.salvarComId("membros", "novo", { nome: "Pessoa Nova", email: "nova@exemplo.com", status: "pendente", papel: "basico", permissoes: [] });
  });
  await page.goto("/studio/#/hoje");
  await page.locator(".numero-pendencias").click();
  const janela = page.locator(".modal").last();
  await janela.getByRole("button", { name: "Excluir pendência: Proposta de teste" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/orcamentos"].teste.respostaProposta.vistoEm)).toBeGreaterThan(0);
  await janela.getByRole("button", { name: "Excluir pendência: Proposta parada" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/orcamentos"].parado.pendenciaDispensada)).toBe(true);
  await expect(janela.locator(".pendencia-proposta")).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(window.__store["espacos/hyper/orcamentos"]))).toEqual(expect.arrayContaining(["teste", "parado"]));
  await janela.getByRole("button", { name: "Excluir pendência: Pessoa Nova" }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect.poll(() => page.evaluate(() => !!window.__store["espacos/hyper/membros"].novo)).toBe(false);
  await expect(janela).toContainText("Nenhuma pendência");
  expect(erros).toEqual([]);
});

test("orçamento: monta com os serviços do catálogo e calcula o total com desconto", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/financeiro/orcamentos");
  await page.getByRole("button", { name: "+ Orçamento" }).click();
  await page.locator(".modal input[placeholder='Nome da empresa ou pessoa']").fill("Padaria Exemplo");
  await page.locator(".item-orcamento input[aria-label='Preço (R$)']").fill("1000");
  await page.locator(".modal label", { hasText: "Desconto sobre a tabela (%)" }).locator("input").fill("10");
  await expect(page.locator(".totais-orcamento")).toContainText("900,00/mês");
  await page.locator(".modal").getByRole("button", { name: "Salvar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/orcamentos"] || {})[0]?.valorMensal)).toBe(900);
  const o = await page.evaluate(() => Object.values(window.__store["espacos/hyper/orcamentos"])[0]);
  expect(o).toMatchObject({ para: "Padaria Exemplo", desconto: 10, recorrente: true });
  expect(o.itens[0].nome).toContain("tráfego");
});

test("contrato puxa o preço da tabela dos serviços e aplica o desconto", async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => {
    const db = await import("/studio/js/db.js");
    const c = await import("/studio/js/comercial.js");
    await db.salvarComId("config", "comercial", { servicos: c.SERVICOS_PADRAO.map((s) => ({ ...s, preco: s.id === "trafego" ? 800 : s.id === "landing" ? 1200 : 0 })) });
    (await import("/studio/js/views/comercial.js")).abrirGeradorContrato("loja");
  });
  await page.locator(".chip-check", { hasText: "Gestão de tráfego pago" }).locator("input").check();
  await expect(page.locator("#f-mensalidade")).toHaveValue("800");
  await page.locator(".chip-check", { hasText: "Criação de landing page" }).locator("input").check();
  await expect(page.locator("#f-valorUnico")).toHaveValue("1200");
  await page.fill("#f-desconto", "10");
  await expect(page.locator("#f-mensalidade")).toHaveValue("720");
  await expect(page.locator("#f-valorUnico")).toHaveValue("1080");
  await page.fill("#f-mensalidade", "700");
  await expect(page.locator(".tabela-precos")).toContainText("12,5% de desconto");
  await page.fill("#f-contratante", "Loja Exemplo LTDA");
  await page.getByRole("button", { name: "Ver contrato" }).click();
  const texto = (await page.locator(".previa-contrato").inputValue()).replace(/ /g, " ");
  expect(texto).toContain("R$ 700,00 (setecentos reais)");
  expect(texto).toContain("R$ 1.080,00 (mil e oitenta reais)");
  expect(await page.evaluate(() => window.__store["espacos/hyper/contratos"].loja.mensalidade)).toBe(700);
});


test("proposta: condições de pagamento e escopo no formato da Hyper", async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(async () => {
    const c = await import("/studio/js/comercial.js");
    const o = { para: "Academia Exemplo", titulo: "Aniversário", parcelas: 2, descontoAvista: 5,
      itens: [{ nome: "Criação gráfica", preco: 750, qtd: 1, tipo: "unico", detalhes: ["Carrosséis", "Convites"], nota: "Um total de 14 criativos." },
        { nome: "Produção de 2 vídeos", preco: 250, qtd: 2, tipo: "unico", detalhes: [] }] };
    return { pag: c.textoPagamento(o), html: await c.documentoOrcamento(o) };
  });
  expect(r.pag.replace(/ /g, " ")).toBe("Pagamento em 2x de R$ 625,00 ou desconto de 5% para pagamento à vista (R$ 1.187,50)!");
  expect(r.html).toContain("1. CRIAÇÃO GRÁFICA");
  expect(r.html).toContain("<li>Convites</li>");
  expect(r.html).toContain("Um total de 14 criativos.");
  expect(r.html.replace(/ /g, " ")).toContain("Valor total do projeto: R$ 1.250,00");
});


test("confirmar é verde e cancelar é vermelho", async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => { (await import("/studio/js/ui.js")).confirmar("Tudo certo?"); });
  const cor = (nome) => page.locator(".modal").getByRole("button", { name: nome, exact: true }).evaluate((b) => getComputedStyle(b).backgroundColor);
  expect(await cor("Confirmar")).toBe("rgb(30, 142, 78)");
  expect(await page.locator(".modal").getByRole("button", { name: "Cancelar" }).evaluate((b) => getComputedStyle(b).color)).toBe("rgb(179, 38, 30)");
});



test("celular: barra de baixo com 5 atalhos e o + no meio", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  const itens = page.locator("#nav-movel > *");
  await expect(itens).toHaveCount(5);
  await expect(itens.nth(2)).toHaveClass(/nav-novo/);
  const caixa = await itens.nth(2).boundingBox();
  expect(Math.abs(caixa.x + caixa.width / 2 - 195)).toBeLessThan(6);
  await itens.nth(2).click(); // o "+" oferece post, tarefa ou compromisso
  await expect(page.locator(".modal .escolha-dia button")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await page.goto("/studio/#/financeiro");
  for (const n of await page.locator(".numero strong").all()) expect(await n.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
});

test("status da tarefa em botões", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/tarefas");
  await page.getByRole("button", { name: /\+ Novo/ }).click();
  await page.getByRole("menuitem", { name: /Tarefa/ }).click();
  await page.fill("#f-titulo", "Estúdio");
  await page.selectOption("#f-tipo", { index: 1 });
  await expect(page.locator("#f-clienteId option", { hasText: "Grupo Exemplo" })).toHaveCount(1);
  await page.selectOption("#f-clienteId", "grupo");
  const status = page.locator("#f-status");
  await expect(status).toBeVisible();
  await status.getByRole("radio", { name: "Em andamento" }).click();
  await page.click(".modal button[type=submit]");
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas"]).find((t) => t.titulo === "Estúdio")?.status)).toBe("andamento");
});


test("topo de Tarefas igual nas quatro visões e logo leva para o Hoje", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/tarefas");
  const medidas = [];
  for (const visao of ["Calendário", "Quadro", "Lista", "Equipe"]) {
    await page.locator(".visoes-tarefas").getByRole("tab", { name: new RegExp(visao) }).click();
    await expect(page.locator(".visoes-tarefas [aria-selected=true]")).toContainText(visao);
    await expect(page.locator("#conteudo h1")).toHaveText("Tarefas");
    await expect(page.getByRole("button", { name: /\+ Novo/ })).toBeVisible();
    await expect(page.locator("#busca-tarefas")).toBeVisible();
    medidas.push(await page.locator(".filtros-tarefas").evaluate((e) => Math.round(e.getBoundingClientRect().top)));
    await expect(page.locator(".navegador-mes")).toBeVisible({ visible: visao === "Calendário" });
  }
  expect(new Set(medidas).size, JSON.stringify(medidas)).toBe(1); // os filtros não mudam de lugar
  await page.getByRole("button", { name: /\+ Novo/ }).click();
  await expect(page.getByRole("menuitem")).toHaveCount(4);
  await page.locator("#conteudo h1").click();
  await expect(page.getByRole("menuitem")).toHaveCount(0);
  await page.locator(".lateral-menu a.marca").click();
  await expect(page).toHaveURL(/#\/hoje/);
});

test("grupo: escolhe a marca antes e a ficha fica igual à de um cliente comum", async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => {
    const db = await import("/studio/js/db.js");
    await db.salvarComId("marcas", "ma", { nome: "Marca A", clienteId: "grupo", ativo: true, paleta: ["#2D6CDF"] });
    await db.salvarComId("marcas", "mb", { nome: "Marca B", clienteId: "grupo", ativo: true, paleta: ["#B4415A"], instagram: "@marcab" });
  });
  await page.goto("/studio/#/clientes/grupo");
  await expect(page.locator("#conteudo")).toContainText("Qual marca você quer abrir?");
  await expect(page.locator(".cartao-marca")).toHaveCount(3); // Marca A, Marca B e o geral do grupo
  await page.locator(".cartao-marca", { hasText: "Marca A" }).click();
  await expect(page).toHaveURL(/#\/clientes\/grupo\/marca\/ma/);
  await expect(page.locator("#conteudo h1")).toHaveText("Marca A");
  const abas = await page.locator(".ficha .abas [role=tab]").allTextContents();
  expect(abas).toEqual(["Marca", "Campanhas", "Contas"]); // escopo no geral do grupo; tráfego, resultados e financeiro nos menus próprios
  await page.getByRole("tab", { name: "Contas" }).click();
  await expect(page.locator(".cartao-conta")).toHaveCount(1);
  await page.getByRole("button", { name: "Editar redes" }).click();
  await page.fill("#f-googleMeuNegocio", "https://g.page/marca-a");
  await page.fill("#f-linkedin", "linkedin.com/company/marca-a");
  await page.click(".modal button[type=submit]");
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/marcas"].ma.googleMeuNegocio)).toBe("https://g.page/marca-a");
  expect(await page.evaluate(() => window.__store["espacos/hyper/clientes"].grupo.linkedin || "")).toBe("");
  await expect(page.locator(".cartao-conta")).toContainText("Google Meu Negócio");

  // Tarefas da marca: abre Tarefas filtrado pelo cliente e pela marca
  await page.getByRole("link", { name: /Tarefas \(/ }).click();
  await expect(page).toHaveURL(/#\/tarefas\/grupo\/ma/);
  await expect(page.locator(".botao-filtros")).toHaveText("Filtros (2) ▾");
  await page.locator(".botao-filtros").click();
  await expect(page.locator(".painel-filtros select[aria-label=Marca]")).toHaveValue("ma");

  // Geral do grupo: escopo; tráfego, relatórios e financeiro abrem nas telas próprias
  await page.goto("/studio/#/clientes/grupo/marca/grupo");
  await expect(page.locator(".ficha .abas").getByRole("tab", { name: "Escopo" })).toHaveCount(1);
  await expect(page.locator(".ficha .abas").getByRole("tab", { name: "Financeiro" })).toHaveCount(0);
  await page.locator(".atalhos-cliente").getByRole("link", { name: "↗ Tráfego pago" }).click();
  await expect(page).toHaveURL(/#\/trafego\/grupo/);
  await expect(page.locator("select[aria-label=Cliente]")).toHaveValue("grupo");

  // Cliente comum: abre direto, mesmas abas de redes, sem Tarefas/Conteúdo
  await page.goto("/studio/#/clientes/loja");
  await expect(page.locator(".ficha .abas").getByRole("tab", { name: "Tarefas" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Contas" }).click();
  await page.getByRole("button", { name: "Editar redes" }).click();
  await expect(page.locator("#f-googleMeuNegocio")).toBeVisible();
});

test("portal do cliente: só as marcas dele, aprova, pede ajuste e sugere post", async ({ page }) => {
  const erros = await abrir(page, {
    usuario: { uid: "cli", displayName: "Carla Cliente", email: "carla@exemplo.com" }, semMenu: true,
    membros: {
      hyper: { nome: "Hyper", email: "hyper@exemplo.com", papel: "admin", status: "ativo" },
      cli: { nome: "Carla Cliente", email: "carla@exemplo.com", papel: "cliente", status: "ativo", permissoes: [], acessoClientes: "alguns", clientes: ["grupo"], marcas: ["ma"] }
    },
    extra: {
      marcas: { ma: { nome: "Marca A", clienteId: "grupo", ativo: true, paleta: ["#2D6CDF"], tomDeVoz: "Animado e próximo", instagram: "@marcaa" },
        mb: { nome: "Marca B", clienteId: "grupo", ativo: true, paleta: ["#B4415A"] } },
      tarefas: {
        pa: { titulo: "Post para aprovar", tipo: "Conteúdo", clienteId: "grupo", marcaId: "ma", status: "andamento", statusConteudo: "aprovacao", dataPublicacao: dia(3), prazo: dia(3), copy: "Legenda do post A", checklist: [] },
        pc: { titulo: "Post com ajuste", tipo: "Conteúdo", clienteId: "grupo", marcaId: "ma", status: "andamento", statusConteudo: "aprovacao", dataPublicacao: dia(4), prazo: dia(4), checklist: [] },
        pb: { titulo: "Post da outra marca", tipo: "Conteúdo", clienteId: "grupo", marcaId: "mb", status: "andamento", statusConteudo: "aprovacao", dataPublicacao: dia(3), prazo: dia(3), checklist: [] },
        pp: { titulo: "Post publicado antigo", tipo: "Conteúdo", clienteId: "grupo", marcaId: "ma", status: "concluido", statusConteudo: "publicado", rede: "Instagram", dataPublicacao: `${MES}-01`, prazo: `${MES}-01`, qtdArtes: 0, artes: [], checklist: [] }
      }
    }
  });
  await expect(page.locator("#menu")).toContainText("Início");
  const menu = await page.locator("#menu a").allTextContents();
  expect(menu.join(" ")).not.toMatch(/Tarefas|Financeiro|Clientes|Ajustes/);
  await expect(page.locator("#conteudo")).toContainText("Para aprovar (2)");
  await expect(page.locator(".portal-post").first()).toContainText("Para você aprovar"); // etapas com nomes simples
  await expect(page.locator("#conteudo")).not.toContainText("Post da outra marca");
  await expect(page.locator("#conteudo")).not.toContainText("Revisar campanhas");

  await page.locator(".portal-post", { hasText: "Post para aprovar" }).getByRole("button", { name: /Aprovar/ }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pa.statusConteudo)).toBe("aprovado");

  await page.locator(".portal-post", { hasText: "Post com ajuste" }).getByRole("button", { name: "Pedir revisão" }).click();
  await page.fill("#f-comentario", "Trocar a foto");
  await page.click(".modal button[type=submit]");
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pc.aprovacaoCliente?.comentario)).toBe("Trocar a foto");
  expect(await page.evaluate(() => window.__store["espacos/hyper/tarefas"].pc.statusConteudo)).toBe("producao");

  await page.getByRole("button", { name: "+ Sugerir um post" }).click();
  await page.fill("#f-titulo", "Ideia da Carla");
  await page.click(".modal button[type=submit]");
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas"]).find((t) => t.titulo === "Ideia da Carla")))
    .toMatchObject({ tipo: "Conteúdo", clienteId: "grupo", marcaId: "ma", statusConteudo: "ideia", sugeridoPeloCliente: "Carla Cliente" });

  // Publicado há mais de 7 dias (imagem já apagada pela faxina): aviso com o link do perfil, não um buraco
  await page.goto("/studio/#/calendario");
  await page.locator(".portal-post", { hasText: "Post publicado antigo" }).getByRole("button", { name: /Ver post/ }).click();
  await expect(page.locator(".modal .arte-publicada")).toContainText("já está publicada no Instagram");
  await expect(page.locator(".modal .arte-publicada a")).toHaveAttribute("href", "https://instagram.com/marcaa");
  await page.keyboard.press("Escape");

  await page.goto("/studio/#/marca");
  await expect(page.locator("#conteudo")).toContainText("Animado e próximo");
  await page.goto("/studio/#/financeiro"); // tela da equipe: volta para o Início
  await expect(page.locator("#conteudo h1")).toContainText("Olá, Carla");
  expect(erros).toEqual([]);
});

test("administrador adiciona uma pessoa do cliente com uma marca só; financeiro não é área da equipe", async ({ page }) => {
  await abrir(page, { extra: { marcas: { ma: { nome: "Marca A", clienteId: "grupo", ativo: true, paleta: [] } } } });
  await page.goto("/studio/#/usuarios");
  await page.getByRole("button", { name: /Adicionar usuário/ }).click();
  await expect(page.locator(".modal .chip-check", { hasText: "Financeiro" })).toHaveCount(0);
  await page.fill("#f-nome", "Carla");
  await page.fill("#f-email", "Carla@Exemplo.com");
  await page.locator(".modal .tipo-acesso label", { hasText: "Cliente" }).click();
  await page.locator(".modal .lista-clientes-acesso:visible .chip-check", { hasText: "Grupo Exemplo" }).locator("input").check();
  await page.locator(".modal .lista-marcas-acesso .chip-check", { hasText: "Marca A" }).locator("input").check();
  await page.click(".modal button[type=submit]");
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/convites"]?.["carla@exemplo.com"]))
    .toMatchObject({ papel: "cliente", acessoClientes: "alguns", clientes: ["grupo"], marcas: ["ma"], permissoes: [] });
});

test("portal do cliente: sem Studio; sugere post e cria a copy pelo pedido", async ({ page }) => {
  await abrir(page, {
    usuario: { uid: "cli", displayName: "Carla Cliente", email: "carla@exemplo.com" }, semMenu: true,
    membros: {
      hyper: { nome: "Hyper", email: "hyper@exemplo.com", papel: "admin", status: "ativo" },
      cli: { nome: "Carla Cliente", email: "carla@exemplo.com", papel: "cliente", status: "ativo", permissoes: [], acessoClientes: "alguns", clientes: ["loja"], marcas: [] }
    }
  });
  await expect(page.locator("#menu")).not.toContainText("Studio");
  await page.goto("/studio/#/studio");
  await expect(page).toHaveURL(/#\/inicio/);
  await page.getByRole("button", { name: "+ Sugerir um post" }).click();
  await page.fill("#f-titulo", "Promoção de inverno");
  await page.getByRole("button", { name: "✨ Criar copy" }).click();
  const janela = page.locator(".modal").last();
  await janela.locator("summary", { hasText: "Ver o pedido" }).click();
  await expect(janela.locator(".pedido-ia")).toContainText("[LEGENDA]");
  await janela.locator("#ia-resposta").fill("[LEGENDA]\nChegou o inverno na Loja!");
  await janela.getByRole("button", { name: "Usar resposta" }).click();
  await expect(page.locator("#f-copy")).toHaveValue("Chegou o inverno na Loja!");
  await page.getByRole("button", { name: "Enviar sugestão" }).click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas"]).find((t) => t.titulo === "Promoção de inverno")))
    .toMatchObject({ clienteId: "loja", statusConteudo: "ideia", copy: "Chegou o inverno na Loja!", sugeridoPeloCliente: "Carla Cliente" });
});

test("Produzir semana: posts planejados viram checklist dentro da tarefa; extras ficam soltos", async ({ page }) => {
  const erros = await abrir(page, { extra: { tarefas: {
    prod: { titulo: "Produzir semana — Loja Exemplo", tipo: "Produção", clienteId: "loja", prazo: dia(0), status: "a_fazer", semanaInicio: dia(2), rotina: "producao", checklist: [] },
    pA: { titulo: "Post planejado A", tipo: "Conteúdo", clienteId: "loja", formato: "Carrossel", rede: "Instagram", dataPublicacao: dia(3), prazo: dia(2), statusConteudo: "ideia", status: "a_fazer", checklist: [] },
    pB: { titulo: "Post planejado B", tipo: "Conteúdo", clienteId: "loja", formato: "Reels", rede: "Instagram", dataPublicacao: dia(4), prazo: dia(3), statusConteudo: "ideia", status: "a_fazer", checklist: [] },
    pX: { titulo: "Post extra X", tipo: "Conteúdo", clienteId: "loja", formato: "Story", rede: "Instagram", dataPublicacao: dia(3), prazo: dia(2), statusConteudo: "ideia", status: "a_fazer", extra: true, checklist: [] }
  } } });
  // Formato antigo vira o novo
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pB.formato)).toBe("Vídeo");

  await page.goto("/studio/#/tarefas");
  await page.locator(".visoes-tarefas").getByRole("tab", { name: /Quadro/ }).click();
  await expect(page.locator("#conteudo")).toContainText("Produzir semana — Loja Exemplo");
  await expect(page.locator(".cartao-tarefa", { hasText: "Produzir semana" })).toContainText("0/2 posts");
  await expect(page.locator(".cartao-tarefa", { hasText: "Post planejado A" })).toHaveCount(0);
  await expect(page.locator(".cartao-tarefa", { hasText: "Post extra X" })).toHaveCount(1);
  // Na aba Posts aparecem todos
  await expect(page.locator(".filtros-tarefas select")).toHaveCount(0); // barra limpa: busca + Filtros
  await page.locator(".botao-filtros").click();
  await page.locator(".painel-filtros").getByRole("tab", { name: "Posts" }).click();
  await expect(page.locator(".cartao-tarefa", { hasText: "Post planejado A" })).toHaveCount(1);
  await page.locator(".painel-filtros select[aria-label=Formato]").selectOption("Vídeo");
  await expect(page.locator(".cartao-tarefa", { hasText: "Post planejado A" })).toHaveCount(0);
  await expect(page.locator(".filtros-tarefas .filtro-ativo")).toHaveText(["Só posts ✕", "Formato: Vídeo ✕"]);
  await page.getByRole("button", { name: "Tirar filtro Formato: Vídeo" }).click();
  await expect(page.locator(".cartao-tarefa", { hasText: "Post planejado A" })).toHaveCount(1);
  await page.locator(".painel-filtros select[aria-label=Formato]").selectOption("Vídeo");
  await page.locator(".painel-filtros").getByRole("button", { name: "Limpar filtros" }).click();
  await expect(page.locator(".botao-filtros")).toHaveText("Filtros ▾");

  await page.locator(".cartao-tarefa", { hasText: "Produzir semana" }).click();
  await expect(page.locator(".checklist-producao li")).toHaveCount(2);
  // Clicar no item abre o post por cima; Esc fecha só o post
  await page.locator(".item-producao", { hasText: "Post planejado A" }).click();
  await expect(page.locator(".modal")).toHaveCount(2);
  await expect(page.locator(".modal").last()).toContainText("Editar post");
  await expect(page.locator(".modal").last().locator(".faixa-info")).toContainText("Produzir semana");
  await page.keyboard.press("Escape");
  await expect(page.locator(".modal")).toHaveCount(1);
  // Ticar = produzido
  await page.locator(".checklist-producao li", { hasText: "Post planejado A" }).locator("input").check();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pA.produzido)).toBe(true);
  await expect(page.locator(".semana-producao")).toContainText("1/2 produzidos");
  expect(erros).toEqual([]);
});

test("post novo: formatos novos, nasce como extra e Criar copy preenche a copy e o texto da arte", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/tarefas");
  await page.getByRole("button", { name: /\+ Novo/ }).click();
  await page.getByRole("menuitem", { name: /Post/ }).click();
  const opcoes = await page.locator("#f-formato option").allTextContents();
  expect(opcoes).toEqual(["Estático", "Carrossel", "Vídeo", "Story", "Anúncio", "Artigo", "E-mail marketing", "WhatsApp", "Blog", "Outro"]);
  const tipos = await page.locator("#f-tipo option").allTextContents();
  expect(tipos[tipos.length - 1]).toBe("Outro");
  await expect(page.locator("#f-extra")).toBeChecked();
  await page.selectOption("#f-clienteId", "loja");
  await page.fill("#f-titulo", "Post com IA");
  await abaPost(page, "Texto");
  await page.getByRole("button", { name: "✨ Criar copy" }).click();
  const janela = page.locator(".modal").last();
  await expect(janela).toContainText("Ficha da marca para a IA");
  // Só copy: sem escolher outro tipo, sem imagem e sem escrever pela OpenAI aqui dentro
  await expect(janela.getByRole("radio", { name: /Imagem|Anúncio|Adaptar/ })).toHaveCount(0);
  await expect(janela).not.toContainText("OpenAI");
  await expect(janela).toContainText("Sem briefing");
  await janela.locator("summary", { hasText: "Ver o pedido" }).click();
  await expect(janela.locator(".pedido-ia")).toContainText("Manual de escrita da Hyper");
  await expect(janela.locator(".pedido-ia")).toContainText("[LEGENDA]");
  await janela.locator("#ia-resposta").fill("**[LEGENDA]**\nChegou a coleção nova!\n\n## [TEXTO DA ARTE]\nColeção de verão");
  await janela.getByRole("button", { name: "Usar resposta" }).click();
  await expect(page.locator("#f-copy")).toHaveValue("Chegou a coleção nova!");
  await expect(page.locator("#f-textoArte")).toHaveValue(/Coleção de verão/);
});

test("motor de pedidos: manual, marca, exemplos aprovados, data comemorativa e leitura da resposta", async ({ page }) => {
  await abrir(page, { extra: {
    clientes: { loja: { nome: "Loja Exemplo", ativo: true, paleta: ["#C98A00"], tomDeVoz: "Leve e direto", publico: "Mulheres 25-40", evitar: "gírias" } },
    tarefas: { ap: { titulo: "Post aprovado antigo", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", statusConteudo: "publicado", status: "concluido", concluidoEm: dia(-5), dataPublicacao: dia(-5), prazo: dia(-6), copy: "Esta é uma legenda aprovada da loja, com o jeito dela de falar e uma chamada para ação.", checklist: [] } }
  } });
  const r = await page.evaluate(async () => {
    const ia = await import("/studio/js/ia.js");
    const pedido = ia.montarPedido("copy", { clienteId: "loja", marcaId: "", post: { titulo: "Natal na loja", formato: "Carrossel", rede: "Instagram", dataPublicacao: "2026-12-23", roteiro: "Presentes até R$ 100" } });
    const lida = ia.lerResposta("Aqui vai:\n[LEGENDA]\nTexto final\n[LÂMINAS]\nLâmina 1: capa");
    const nada = ia.lerResposta("Só um texto sem marcador");
    return { pedido, lida, nada, medidor: ia.completudeMarca("loja", ""), video: ia.montarPedido("roteiro", { clienteId: "loja", post: { titulo: "x", formato: "Vídeo" } }) };
  });
  expect(r.pedido).toContain("Manual de escrita da Hyper");
  expect(r.pedido).toContain("Tom de voz: Leve e direto");
  expect(r.pedido).toContain("O que evitar (nunca use): gírias");
  expect(r.pedido).toContain("Esta é uma legenda aprovada da loja");
  expect(r.pedido).toContain("Natal (25/12)");
  expect(r.pedido).toContain("Carrossel (em geral de 5 a 10 lâminas)");
  expect(r.pedido).toContain("As três camadas da escrita"); // manual da Hyper (versão do Matheus)
  expect(r.pedido).toContain("Presentes até R$ 100");
  expect(r.lida).toEqual({ LEGENDA: "Texto final", LAMINAS: "Lâmina 1: capa" });
  expect(r.nada).toEqual({ LEGENDA: "Só um texto sem marcador" });
  expect(r.pedido).not.toContain("Estilo de imagem");
  expect(r.pedido).not.toContain("### Visual");
  expect(r.video).toContain("[ROTEIRO]");
  expect(r.medidor.pct).toBeGreaterThan(0);
  expect(r.medidor.faltando).toContain("Persona");
});

test("marca: medidor, sem o quadro de ajustes dos clientes (ficam no Hoje), sem botões de IA, e manual editável em Ajustes", async ({ page }) => {
  await abrir(page, { extra: { tarefas: {
    aj: { titulo: "Post com ajuste", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", statusConteudo: "producao", status: "andamento", dataPublicacao: dia(3), prazo: dia(2),
      aprovacaoCliente: { decisao: "ajuste", comentario: "Não usar a palavra barato", em: Date.now() }, checklist: [] } } } });
  await page.goto("/studio/#/clientes/loja");
  await page.getByRole("tab", { name: "Marca" }).click();
  await expect(page.locator(".medidor-marca")).toContainText("Ficha da marca para a IA");
  await expect(page.getByRole("button", { name: /Kit da marca|Sugerir melhoria/ })).toHaveCount(0);
  await expect(page.locator("#marca-estiloVisual, #marca-identidadeVisual")).toHaveCount(0);
  await expect(page.locator("#marca-fontes")).toHaveCount(1);
  // Os pedidos de ajuste dos clientes não aparecem na marca (ficam em Pendências, no Hoje)
  await expect(page.locator(".aprendizados")).toHaveCount(0);
  await expect(page.locator("#conteudo")).not.toContainText("O que os clientes pediram");
  // Diretriz só de um formato continua valendo só nele
  await page.evaluate(async () => { const db = await import("/studio/js/db.js"); await db.atualizar("clientes", "loja", { diretrizes: "- [Estático] Não usar a palavra barato" }); });
  await expect.poll(() => page.evaluate(async () => { const ia = await import("/studio/js/ia.js");
    return [ia.montarPedido("copy", { clienteId: "loja", post: { titulo: "x", formato: "Estático" } }).includes("Não usar a palavra barato"), ia.montarPedido("carrossel", { clienteId: "loja", post: { titulo: "x", formato: "Carrossel" } }).includes("Não usar a palavra barato")]; })).toEqual([true, false]);

  await page.goto("/studio/#/config");
  await expect(page.locator("#conteudo")).not.toContainText("OpenAI");
  await page.locator("summary", { hasText: "Manual de escrita da Hyper" }).click();
  await page.getByText("Ver e editar o manual").click();
  await page.fill("#manual-hyper", "# Manual de teste\nSempre falar de você.");
  await page.getByRole("button", { name: "Salvar manual" }).click();
  await expect.poll(() => page.evaluate(async () => (await import("/studio/js/ia.js")).montarPedido("copy", { clienteId: "loja", post: { titulo: "x" } }))).toContain("Sempre falar de você.");
});

test("Hoje: cada dia dos próximos 7 dias abre e fecha", async ({ page }) => {
  await abrir(page, { extra: { tarefas: {
    d2: { titulo: "Tarefa depois de amanhã", tipo: "Organização", clienteId: "", prazo: dia(2), status: "a_fazer", checklist: [] }
  } } });
  await page.goto("/studio/#/hoje");
  await page.getByRole("tab", { name: "Equipe" }).click();
  const dia2 = page.locator("details.grupo-dia", { hasText: "Tarefa depois de amanhã" });
  await expect(dia2).toHaveAttribute("open", "");
  await dia2.locator("summary").click();
  await expect(page.locator(".cartao-tarefa", { hasText: "Tarefa depois de amanhã" })).toBeHidden();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("hyper-dias-recolhidos") || "")).toContain("-");
  await page.reload();
  await page.getByRole("tab", { name: "Equipe" }).click();
  await expect(page.locator(".cartao-tarefa", { hasText: "Tarefa depois de amanhã" })).toBeHidden(); // lembra que fechou
  await page.getByRole("button", { name: "Abrir todos" }).click();
  await expect(page.locator(".cartao-tarefa", { hasText: "Tarefa depois de amanhã" })).toBeVisible();
});

test("Enviar para aprovação à vista: no post (link só dele, salva antes) e no topo do calendário", async ({ page }) => {
  const erros = await abrir(page, { extra: { tarefas: {
    solto: { titulo: "Post solto", tipo: "Conteúdo", clienteId: "loja", formato: "Vídeo", rede: "Instagram", dataPublicacao: dia(4), prazo: dia(2), statusConteudo: "ideia", status: "a_fazer", roteiro: "Roteiro do vídeo", checklist: [] }
  } } });
  await page.evaluate(async () => { const c = await import("/studio/js/views/componentes.js"); const db = await import("/studio/js/db.js"); c.abrirTarefa(db.porId("tarefas", "solto")); });
  const barra = page.locator(".modal .barra-aprovacao");
  await expect(barra).toContainText("o cliente aprova o tema e o roteiro");
  await abaPost(page, "Texto");
  await page.locator(".modal #f-roteiro").fill("Roteiro revisado");
  await abaPost(page, "Post");
  await barra.getByRole("button", { name: "🔗 Enviar para aprovação" }).click();
  await expect(page.locator(".modal").last()).toContainText("Link de aprovação");
  const link = await page.evaluate(() => Object.entries(window.__store["espacos/hyper/aprovacoes"]).map(([id, a]) => ({ id, ...a }))[0]);
  expect(link.mes).toBe("post-solto");
  expect(link.rotulo).toContain("“Post solto”");
  expect(link.posts.map((p) => [p.id, p.roteiro, p.tema])).toEqual([["solto", "Roteiro revisado", true]]);
  expect(await page.evaluate(() => window.__store["espacos/hyper/tarefas"].solto.roteiro)).toBe("Roteiro revisado");
  await page.keyboard.press("Escape");
  // Calendário: botão à vista; sem cliente filtrado, pergunta o cliente
  await page.goto("/studio/#/calendario");
  await page.locator(".tela-acoes").getByRole("button", { name: "🔗 Enviar para aprovação" }).click();
  await expect(page.locator(".modal").last()).toContainText("Enviar para aprovação");
  expect(erros).toEqual([]);
});

test("Produzir semana: juntar as semanas seguintes num card só (o card próprio delas sai e a rotina não recria)", async ({ page }) => {
  const erros = await abrir(page, { extra: { tarefas: {
    prod: { titulo: "Produzir semana 01/01 — Loja Exemplo", tipo: "Produção", clienteId: "loja", prazo: dia(0), status: "a_fazer", semanaInicio: dia(2), rotina: "producao", checklist: [] },
    prod2: { titulo: "Produzir semana 08/01 — Loja Exemplo", tipo: "Produção", clienteId: "loja", prazo: dia(7), status: "a_fazer", semanaInicio: dia(9), rotina: "producao", checklist: [] },
    p1: { titulo: "Post semana 1", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", dataPublicacao: dia(3), prazo: dia(2), statusConteudo: "producao", status: "andamento", checklist: [] },
    p2: { titulo: "Post semana 2", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", dataPublicacao: dia(10), prazo: dia(9), statusConteudo: "ideia", status: "a_fazer", checklist: [] },
    p3: { titulo: "Post semana 3", tipo: "Conteúdo", clienteId: "loja", formato: "Vídeo", dataPublicacao: dia(17), prazo: dia(14), statusConteudo: "ideia", status: "a_fazer", checklist: [] },
    p4: { titulo: "Vídeo semana 4", tipo: "Conteúdo", clienteId: "loja", formato: "Vídeo", dataPublicacao: dia(24), prazo: dia(21), statusConteudo: "ideia", status: "a_fazer", checklist: [] }
  } } });
  await page.evaluate(async () => { const c = await import("/studio/js/views/componentes.js"); const db = await import("/studio/js/db.js"); c.abrirTarefa(db.porId("tarefas", "prod")); });
  const caixa = page.locator(".semana-producao");
  await expect(caixa.locator(".checklist-producao").first().locator("li")).toHaveCount(1);
  await caixa.getByRole("button", { name: "＋ Juntar outras semanas" }).click();
  const janela = page.locator(".modal").last();
  await expect(janela).toContainText("tem card próprio, que sai");
  await janela.locator(".chip-check").nth(0).locator("input").check();
  await janela.locator(".chip-check").nth(1).locator("input").check();
  await janela.getByRole("button", { name: "Juntar" }).click();
  await expect(caixa.locator("h3").first()).toContainText("Posts de 3 semanas");
  await expect(caixa.locator(".checklist-producao").first().locator("li")).toHaveCount(3);
  // Roteiros: os vídeos da semana depois da última juntada
  await expect(caixa).toContainText("Vídeo semana 4");
  // O card próprio da semana 2 saiu; o título mostra as semanas; a rotina não recria
  await expect.poll(() => page.evaluate(() => !!window.__store["espacos/hyper/tarefas"].prod2)).toBe(false);
  const prod = await page.evaluate(() => window.__store["espacos/hyper/tarefas"].prod);
  expect(prod.semanasJuntas).toHaveLength(2);
  expect(prod.titulo).toMatch(/^Produzir semanas .* — Loja Exemplo$/);
  expect(await page.evaluate(async (s) => (await import("/studio/js/producao.js")).producaoQueJuntou("loja", s)?.id, prod.semanasJuntas[0])).toBe("prod");
  // Mandar tudo para aprovação num link só
  await caixa.getByRole("button", { name: /Enviar semanas para aprovação/ }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/aprovacoes"] || {})[0]?.posts?.length)).toBe(3);
  expect(await page.evaluate(() => Object.values(window.__store["espacos/hyper/aprovacoes"])[0].rotulo)).toMatch(/^semanas de/);
  await page.keyboard.press("Escape");
  // Tirar uma semana juntada
  await caixa.locator(".chip-semana").last().getByRole("button").click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(caixa.locator(".checklist-producao").first().locator("li")).toHaveCount(2);
  expect(erros).toEqual([]);
});

test("+ Novo → Material para aprovação: posts que já estão no app + material feito fora, num link só", async ({ page }) => {
  const erros = await abrir(page, { extra: { tarefas: {
    ja: { titulo: "Post já no app", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", dataPublicacao: dia(20), prazo: dia(18), statusConteudo: "producao", status: "andamento", copy: "Legenda", checklist: [] },
    pub: { titulo: "Post publicado", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", dataPublicacao: dia(1), prazo: dia(0), statusConteudo: "publicado", status: "concluido", checklist: [] }
  } } });
  await page.goto("/studio/#/hoje");
  await page.getByRole("button", { name: "+ Novo" }).click();
  await page.getByRole("menuitem", { name: /Material para aprovação/ }).click();
  const janela = page.locator(".modal").last();
  await expect(janela.getByRole("button", { name: /Gerar link para aprovação/ })).toBeDisabled();
  await janela.locator("#lote-cliente").selectOption("loja");
  await expect(janela.locator(".lista-lote li")).toHaveCount(1);
  await janela.locator(".lista-lote li", { hasText: "Post já no app" }).locator("input").check();
  await janela.getByRole("button", { name: "+ Adicionar material" }).click();
  await janela.getByLabel("Título do material 1").fill("Arte feita no Canva");
  await janela.locator(".material-lote textarea").fill("Legenda da arte");
  await janela.getByLabel("Imagens do material 1").setInputFiles({ name: "arte.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64") });
  await janela.getByRole("button", { name: "🔗 Gerar link para aprovação (2)" }).click();
  await expect(page.locator(".modal").last()).toContainText("Link de aprovação");
  const novo = await page.evaluate(() => Object.entries(window.__store["espacos/hyper/tarefas"]).map(([id, t]) => ({ id, ...t })).find((t) => t.titulo === "Arte feita no Canva"));
  expect(novo).toMatchObject({ tipo: "Conteúdo", clienteId: "loja", copy: "Legenda da arte", extra: true, produzido: true });
  const link = await page.evaluate(() => Object.values(window.__store["espacos/hyper/aprovacoes"])[0]);
  expect(link.rotulo).toBe("material para aprovação");
  expect(link.posts.map((p) => p.titulo).sort()).toEqual(["Arte feita no Canva", "Post já no app"]);
  expect(link.posts.find((p) => p.titulo === "Arte feita no Canva").temArte).toBe(true);
  expect(erros).toEqual([]);
});

test("Produzir semana: roteiros dos vídeos da semana seguinte, alerta, aprovação e copiar semana", async ({ page }) => {
  const erros = await abrir(page, { extra: { tarefas: {
    prod: { titulo: "Produzir semana — Loja Exemplo", tipo: "Produção", clienteId: "loja", prazo: dia(0), status: "a_fazer", semanaInicio: dia(2), rotina: "producao", checklist: [] },
    pA: { titulo: "Post da semana A", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", rede: "Instagram", dataPublicacao: dia(2), prazo: dia(1), statusConteudo: "producao", status: "andamento", copy: "Legenda A", checklist: [] },
    pB: { titulo: "Post da semana B", tipo: "Conteúdo", clienteId: "loja", formato: "Carrossel", rede: "Instagram", dataPublicacao: dia(5), prazo: dia(3), statusConteudo: "ideia", status: "a_fazer", checklist: [] },
    vid: { titulo: "Vídeo da outra semana", tipo: "Conteúdo", clienteId: "loja", formato: "Vídeo", rede: "Instagram", dataPublicacao: dia(10), prazo: dia(7), statusConteudo: "ideia", status: "a_fazer", checklist: [] }
  } } });
  await page.goto("/studio/#/tarefas");
  await page.locator(".visoes-tarefas").getByRole("tab", { name: /Quadro/ }).click();
  await expect(page.locator(".cartao-tarefa", { hasText: "Produzir semana" })).toContainText("perto da data");
  await page.locator(".cartao-tarefa", { hasText: "Produzir semana" }).click();
  await expect(page.locator(".semana-producao .faixa-alerta")).toContainText("2 dias");
  // Roteiro do vídeo da semana seguinte
  await expect(page.locator(".semana-producao")).toContainText("Roteiros dos vídeos da semana seguinte");
  await page.locator(".checklist-producao li", { hasText: "Vídeo da outra semana" }).locator("input").check();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].vid.roteiroPronto)).toBe(true);
  // Produzido → mandar a semana para aprovação (link da semana)
  await page.locator(".checklist-producao li", { hasText: "Post da semana A" }).locator("input").check();
  await expect(page.locator(".aviso")).toContainText("Mandar para aprovação");
  // O botão fica no topo da semana e leva os produzidos + os roteiros prontos
  await expect(page.locator(".semana-producao .barra-aprovacao")).toContainText("1 post produzido + 1 roteiro pronto");
  await page.getByRole("button", { name: /Enviar semana para aprovação \(2\)/ }).click();
  await expect(page.locator(".modal").last()).toContainText("Link de aprovação");
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].pA.statusConteudo)).toBe("aprovacao");
  const noLink = await page.evaluate(() => Object.values(window.__store["espacos/hyper/aprovacoes"])[0].posts.map((p) => [p.id, p.tema]));
  expect(noLink).toEqual([["pA", false], ["vid", true]]);
  expect(await page.evaluate(() => typeof window.__store["espacos/hyper/tarefas"].pA.aprovacaoDesde)).toBe("number");
  expect(await page.evaluate(() => Object.values(window.__store["espacos/hyper/aprovacoes"] || {})[0]?.rotulo)).toContain("semana de");
  await page.keyboard.press("Escape");
  // Copiar os posts para a semana seguinte
  await page.getByRole("button", { name: /Copiar para outra semana/ }).click();
  await page.locator(".modal").last().locator("button[type=submit]").click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas"]).filter((t) => t.titulo === "Post da semana B").length)).toBe(2);
  expect(erros).toEqual([]);
});

test("Ajustes: menus configuráveis aparecem no card; prazo automático, pilar, briefing e duplicar", async ({ page }) => {
  await abrir(page, { extra: { clientes: { loja: { nome: "Loja Exemplo", ativo: true, paleta: [], cor: "#C98A00", tomDeVoz: "Leve e direto", pilares: "Educativo\nOferta" } } } });
  await page.goto("/studio/#/config");
  await page.locator("summary", { hasText: "Menus e listas" }).click();
  await page.getByText("Editar menus").click();
  const tipos = page.locator(".editor-lista", { hasText: "Tipos de tarefa" });
  await expect(tipos.locator("li", { hasText: "Conteúdo" }).getByRole("button", { name: /Tirar/ })).toHaveCount(0); // fixo
  await tipos.locator("input[type=text]").fill("Jurídico");
  await tipos.getByRole("button", { name: "+ Adicionar" }).click();
  const formatos = page.locator(".editor-lista", { hasText: "Formatos de post" });
  await formatos.locator("li", { hasText: "Vídeo" }).locator("input[type=number]").fill("4");
  await page.getByRole("button", { name: "Salvar menus" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/config"]?.listas?.tipos)).toContain("Jurídico");
  // Espera o app aplicar a configuração nova (chega pelo ouvinte do banco)
  await expect.poll(() => page.evaluate(async () => (await import("/studio/js/constantes.js")).ANTECEDENCIA["Vídeo"])).toBe(4);

  await page.goto("/studio/#/tarefas");
  await page.getByRole("button", { name: /\+ Novo/ }).click();
  await page.getByRole("menuitem", { name: /Post/ }).click();
  expect(await page.locator("#f-tipo option").allTextContents()).toContain("Jurídico");
  await page.selectOption("#f-clienteId", "loja");
  await page.selectOption("#f-formato", "Vídeo");
  await page.fill("#f-dataPublicacao", dia(10));
  await page.locator("#f-dataPublicacao").dispatchEvent("change");
  await expect(page.locator("#f-prazo")).toHaveValue(dia(6)); // 4 dias antes (configurado)
  expect(await page.locator("#f-pilar option").allTextContents()).toEqual(["—", "Educativo", "Oferta"]);
  await page.selectOption("#f-pilar", "Oferta");
  await abaPost(page, "Texto");
  await page.getByRole("button", { name: "Montar briefing" }).click();
  await page.locator(".modal").last().locator("#f-assunto").fill("Aula experimental");
  await page.locator(".modal").last().locator("#f-cta").fill("Chamar no WhatsApp");
  await page.locator(".modal").last().locator("button[type=submit]").click();
  await expect(page.locator("#f-roteiro")).toHaveValue(/Assunto: Aula experimental[\s\S]*Chamada para ação: Chamar no WhatsApp/);
  await abaPost(page, "Post");
  await page.fill("#f-titulo", "Post com pilar");
  await page.locator(".modal button[type=submit]").click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas"]).find((t) => t.titulo === "Post com pilar")?.pilar)).toBe("Oferta");

  // Duplicar
  const id = await page.evaluate(() => Object.entries(window.__store["espacos/hyper/tarefas"]).find(([, t]) => t.titulo === "Post com pilar")[0]);
  await page.evaluate(async (id) => { const c = await import("/studio/js/views/componentes.js"); const db = await import("/studio/js/db.js"); c.abrirTarefa(db.porId("tarefas", id)); }, id);
  await page.getByRole("button", { name: "⧉ Duplicar" }).click();
  await expect(page.locator("#f-titulo")).toHaveValue("Post com pilar (cópia)");
  await page.keyboard.press("Escape");

  // Pilares do mês no calendário (cliente filtrado)
  await page.goto(`/studio/#/calendario/loja/${dia(10).slice(0, 7)}`);
  await expect(page.locator(".resumo-pilares")).toContainText("Oferta · 1");
  await expect(page.locator(".resumo-pilares")).toContainText("Educativo · 0");
});

test("pedido de copy certo para cada formato, vídeo já gravado, anúncio, exemplos marcados e texto de tarefa", async ({ page }) => {
  await abrir(page, { extra: { tarefas: {
    ex1: { titulo: "Post marcado", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", statusConteudo: "ideia", status: "a_fazer", dataPublicacao: dia(-3), prazo: dia(-4), exemplo: true, copy: "Esta é a copy marcada como exemplo pela equipe, com o jeito da loja.", checklist: [] },
    ex2: { titulo: "Post aprovado comum", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", statusConteudo: "publicado", status: "concluido", concluidoEm: dia(-2), dataPublicacao: dia(-2), prazo: dia(-3), copy: "Copy aprovada mas que ninguém marcou como exemplo para a IA aprender.", checklist: [] } } } });
  const r = await page.evaluate(async () => {
    const ia = await import("/studio/js/ia.js");
    const p = (post) => ia.montarPedido(ia.tipoDoPedido(post), { clienteId: "loja", marcaId: "", post: { titulo: "Tema", ...post } });
    return {
      tipos: ["Estático", "Carrossel", "Vídeo", "Story", "Anúncio", "Artigo", "Blog", "E-mail marketing", "WhatsApp", "Outro"].map((formato) => ia.tipoDoPedido({ tipo: "Conteúdo", formato })),
      gravado: ia.tipoDoPedido({ tipo: "Conteúdo", formato: "Vídeo", videoGravado: true }),
      tarefa: ia.tipoDoPedido({ tipo: "Projeto" }),
      email: p({ formato: "E-mail marketing" }), artigo: p({ formato: "Artigo" }), anuncio: p({ formato: "Anúncio" }),
      video: p({ formato: "Vídeo", videoGravado: true, transcricao: "Oi, eu sou a Ana e hoje vou mostrar a coleção." }),
      texto: ia.montarPedido("texto", { clienteId: "loja", post: { tipo: "Projeto", titulo: "Apresentação comercial", notas: "Para lojistas" } }),
      exemplos: ia.exemplosDaMarca("loja", "").map((t) => t.id),
      email2: ia.camposDaResposta(ia.lerResposta("[ASSUNTO]\nA\n[PRÉ-CABEÇALHO]\nB\n[TEXTO]\nCorpo do e-mail\n[BOTÃO]\nComprar")),
      anuncio2: ia.camposDaResposta(ia.lerResposta("[TEXTO PRINCIPAL]\nVariação 1\n[TÍTULO]\nT1"))
    };
  });
  expect(r.tipos).toEqual(["copy", "carrossel", "roteiro", "stories", "anuncio", "artigo", "artigo", "email", "whatsapp", "copy"]);
  expect(r.gravado).toBe("videoGravado");
  expect(r.tarefa).toBe("texto");
  expect(r.email).toContain("[ASSUNTO]"); expect(r.email).toContain("[PRÉ-CABEÇALHO]"); expect(r.email).not.toContain("[LEGENDA]");
  expect(r.artigo).toContain("[TÍTULO]"); expect(r.artigo).toContain("[TEXTO]");
  expect(r.anuncio).toContain("[TEXTO PRINCIPAL]"); expect(r.anuncio).toContain("políticas de anúncios");
  expect(r.video).toContain("Transcrição do vídeo já gravado"); expect(r.video).not.toContain("[ROTEIRO]");
  expect(r.texto).toContain("Apresentação comercial"); expect(r.texto).toContain("Para lojistas"); expect(r.texto).toContain("[TEXTO]");
  expect(r.exemplos).toEqual(["ex1"]); // marcado tem preferência sobre aprovado
  expect(r.email2).toEqual({ copy: "Corpo do e-mail", textoArte: "ASSUNTO\nA\n\nPRÉ-CABEÇALHO\nB\n\nBOTÃO\nComprar" });
  expect(r.anuncio2.copy).toBe("Variação 1");

  // No post: objetivo é a etapa do funil; vídeo já gravado pede a transcrição
  await page.goto("/studio/#/tarefas");
  await page.getByRole("button", { name: /\+ Novo/ }).click();
  await page.getByRole("menuitem", { name: /Post/ }).click();
  await expect(page.locator("#f-objetivo option")).toHaveText(["—", "Reconhecimento", "Consideração", "Conversão", "Relacionamento"]);
  await page.selectOption("#f-formato", "Vídeo");
  await abaPost(page, "Texto");
  await page.locator("#f-videoGravado").check();
  await expect(page.locator("#f-transcricao")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Fechar sem salvar" }).click();
  // Tarefa comum: campo Texto com "Criar texto"
  await page.getByRole("button", { name: /\+ Novo/ }).click();
  await page.getByRole("menuitem", { name: /Tarefa/ }).click();
  await page.selectOption("#f-tipo", "Projeto");
  await page.selectOption("#f-clienteId", "loja");
  await page.fill("#f-titulo", "Apresentação comercial");
  await page.getByRole("button", { name: "✨ Criar texto" }).click();
  const janela = page.locator(".modal").last();
  await janela.locator("#ia-resposta").fill("[TEXTO]\nSlide 1: quem somos");
  await janela.getByRole("button", { name: "Usar resposta" }).click();
  await expect(page.locator("#f-texto")).toHaveValue(/Slide 1: quem somos/);
});

test("campanha: agrupa peças na ficha, aparece no post e entra no pedido de copy", async ({ page }) => {
  const erros = await abrir(page);
  await page.goto("/studio/#/clientes/loja");
  await page.getByRole("tab", { name: "Campanhas" }).click();
  await page.getByRole("button", { name: "+ Campanha" }).click();
  await page.fill("#f-nome", "Natal da Loja");
  await page.fill("#f-mensagem", "O presente certo está aqui");
  await page.fill("#f-condicoes", "10% no Pix até 24/12");
  await page.fill("#f-chamada", "Peça pelo WhatsApp da bio");
  await page.click(".modal button[type=submit]");
  await expect(page.locator(".aba-campanhas .campanha-cartao")).toContainText("Natal da Loja");
  await page.locator(".aba-campanhas .campanha-cartao").getByRole("button", { name: "+ Post" }).click();
  await expect(page.locator("#f-campanhaId")).toHaveValue(/.+/);
  // O post avisa que o briefing da campanha já vai junto; e a janela da IA não pede briefing de novo
  await expect(page.locator(".modal .form-nota")).toContainText("O briefing da campanha");
  await page.fill("#f-titulo", "Cestas de Natal");
  await abaPost(page, "Texto");
  await page.getByRole("button", { name: "✨ Criar copy" }).click();
  await expect(page.locator(".modal").last().locator(".faixa-info")).toContainText('Vai junto o briefing da campanha "Natal da Loja"');
  await expect(page.locator(".modal").last().locator(".faixa-alerta", { hasText: "Sem briefing" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.click(".modal button[type=submit]");
  await expect(page.locator(".aba-campanhas .campanha-cartao")).toContainText("Cestas de Natal");
  await expect(page.locator(".aba-campanhas .campanha-cartao")).toContainText("0 de 1 peça pronta");
  const pedido = await page.evaluate(async () => {
    const t = Object.entries(window.__store["espacos/hyper/tarefas"]).find(([, x]) => x.titulo === "Cestas de Natal");
    const ia = await import("/studio/js/ia.js");
    return ia.montarPedido("copy", { clienteId: "loja", post: { id: t[0], ...t[1] } });
  });
  expect(pedido).toContain("## A campanha deste conteúdo");
  expect(pedido).toContain("10% no Pix até 24/12");
  expect(pedido).toContain("Peça pelo WhatsApp da bio");
  expect(pedido).toContain("Siga o briefing da campanha acima");
  expect(pedido).not.toContain("Briefing: não informado");
  expect(erros).toEqual([]);
});

test("escopo do cliente e datas comemorativas da Hyper", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/clientes/loja");
  await page.getByRole("tab", { name: "Escopo" }).click();
  await page.getByRole("button", { name: "+ Linha" }).click();
  const linha = page.locator(".tabela-escopo tbody tr").last();
  await linha.locator("select[aria-label=Serviço]").selectOption("Social media");
  await linha.locator("select[aria-label=Frequência]").selectOption("Semanal");
  await linha.locator("input[aria-label=Quantidade]").fill("2");
  await page.getByRole("button", { name: "Salvar escopo" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/clientes"].loja.escopo?.at(-1))).toMatchObject({ servico: "Social media", frequencia: "Semanal", quantidade: "2", quem: "Hyper" });
  expect(await page.evaluate(() => window.__store["espacos/hyper/clientes"].loja.servicos)).toContain("Social media");

  // Datas comemorativas ficam na marca; feriados aparecem no calendário de todos
  await page.getByRole("tab", { name: "Marca" }).click();
  await page.locator("details.quadro-marca[data-quadro=pilares] > summary").click();
  await page.fill("#marca-data-quando", "20/01");
  await page.fill("#marca-data-nome", "Dia do Queijo");
  await page.locator(".datas-marca").getByRole("button", { name: "+ Data" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/clientes"].loja.datas)).toEqual([{ quando: "01-20", nome: "Dia do Queijo" }]);
  const datas = await page.evaluate(async () => { const ia = await import("/studio/js/ia.js"); return [ia.datasPerto("2027-01-18", 3, "loja", "").map((d) => d.nome), ia.datasPerto("2027-01-18", 3, "grupo", "").map((d) => d.nome)]; });
  expect(datas[0]).toContain("Dia do Queijo");
  expect(datas[0]).toContain("Janeiro Branco (saúde mental)");
  expect(datas[1]).not.toContain("Dia do Queijo");
  await page.goto("/studio/#/calendario/loja/2027-01");
  await expect(page.locator(".datas-do-mes")).toContainText("Dia do Queijo");
  await expect(page.locator(".cal-dia .data-cal.feriado", { hasText: "Confraternização Universal" })).toHaveCount(1);
  await page.goto("/studio/#/calendario/loja/2027-01/planejar");
  await expect(page.locator(".plano-dia .data-cal.marca", { hasText: "Dia do Queijo" })).toHaveCount(1);
  await page.goto("/studio/#/config");
  await expect(page.locator("#conteudo h2", { hasText: "Datas comemorativas" })).toHaveCount(0);
  await expect(page.locator("#conteudo h2", { hasText: "Espaço dos criativos" })).toHaveCount(0);
});

test("ajustes: quadros recolhem, backup por último e o aberto é lembrado", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/config");
  const quadros = page.locator("#conteudo details.recolhivel");
  await expect(quadros.last().locator("summary")).toHaveText("Backup");
  await expect(page.getByRole("button", { name: "Baixar backup (.json)" })).toBeHidden();
  await quadros.last().locator("summary").click();
  await expect(page.getByRole("button", { name: "Baixar backup (.json)" })).toBeVisible();
  await page.goto("/studio/#/hoje");
  await page.goto("/studio/#/config");
  await expect(page.getByRole("button", { name: "Baixar backup (.json)" })).toBeVisible();
});

test("hoje: + Novo oferece post, tarefa e compromisso", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/hoje");
  await page.getByRole("button", { name: "+ Novo" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["▣ Post", "✓ Tarefa", "◷ Compromisso", "🔗 Material para aprovação"]);
  await page.getByRole("menuitem", { name: "✓ Tarefa" }).click();
  await expect(page.locator(".modal h2")).toHaveText("Nova tarefa");
});

test("planejamento: importar JSON coloca os posts do mês no rascunho", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/calendario/loja/2027-03/planejar");
  await page.getByRole("button", { name: "Importar planejamento (JSON)" }).click();
  await page.fill("#plano-json", JSON.stringify({ tipo: "planejamento-hyper", posts: [
    { data: "2027-03-02", formato: "Carrossel", rede: "Instagram", titulo: "5 dicas de outono", pilar: "Educação", objetivo: "Topo", copy: "Legenda pronta" },
    { data: "2027-03-09", formato: "Reels", titulo: "Bastidores" },
    { data: "2027-04-01", formato: "Estático", titulo: "De outro mês" }] }));
  await expect(page.locator(".previa-briefing")).toContainText("2 posts de");
  await expect(page.locator(".previa-briefing")).toContainText("1 post de outro mês");
  await page.getByRole("button", { name: "Colocar no planejamento" }).click();
  await page.getByRole("button", { name: /Salvar planejamento/ }).click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas"] || {}).filter((t) => t.clienteId === "loja" && (t.dataPublicacao || "").startsWith("2027-03")).length)).toBe(2);
  const post = await page.evaluate(() => Object.values(window.__store["espacos/hyper/tarefas"]).find((t) => t.titulo === "5 dicas de outono"));
  expect(post).toMatchObject({ formato: "Carrossel", pilar: "Educação", copy: "Legenda pronta", tipo: "Conteúdo", statusConteudo: "ideia" });
  // Importar de novo não duplica: os dois já estão no planejamento
  await page.keyboard.press("Escape"); // fecha o "Planejamento salvo"
  await page.getByRole("button", { name: "Importar planejamento (JSON)" }).click();
  await page.fill("#plano-json", JSON.stringify({ posts: [{ data: "2027-03-02", formato: "Carrossel", titulo: "5 Dicas de Outono" }, { data: "2027-03-20", formato: "Estático", titulo: "Novo" }] }));
  await expect(page.locator(".previa-briefing")).toContainText("1 post já está no planejamento");
  await expect(page.locator(".previa-briefing")).toContainText("1 post de");
});

test("aprovação de tema: ideia aprovada pelo link vai para a produção", async ({ page, context }) => {
  await abrir(page);
  await page.evaluate(async () => { const db = await import("/studio/js/db.js"); await db.salvarComId("tarefas", "id1", { titulo: "Ideia de carrossel", tipo: "Conteúdo", clienteId: "grupo", formato: "Carrossel", rede: "Instagram", dataPublicacao: new Date().toISOString().slice(0, 10), roteiro: "5 dicas", statusConteudo: "ideia", status: "a_fazer", checklist: [] }); });
  await page.evaluate(async () => { const a = await import("/studio/js/aprovacoes.js"); await a.gerarLinkAprovacao("grupo", new Date().toISOString().slice(0, 7)); });
  await expect(page.locator(".modal").last()).toContainText("o cliente aprova o tema");
  const link = await page.locator(".modal input[readonly]").inputValue();
  expect(await page.evaluate(() => window.__store["espacos/hyper/tarefas"].id1.statusConteudo)).toBe("ideia");
  const cliente = await context.newPage();
  await rotearMocks(cliente);
  await cliente.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  const cartao = cliente.locator("article.aprov-post", { hasText: "Ideia de carrossel" });
  await expect(cartao).toContainText("Tema para aprovar");
  await cliente.fill("#aprov-nome", "Dona do Grupo");
  await cartao.getByRole("button", { name: "Aprovar tema" }).click();
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].id1.statusConteudo), { timeout: 10000 }).toBe("producao");
});



test("importar briefing dentro da marca: escolhe o bloco certo, converte datas e grava o escopo no cliente", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/config");
  await expect(page.locator("#conteudo")).not.toContainText("Importar arquivo");
  await page.goto("/studio/#/clientes/loja");
  await page.getByRole("tab", { name: "Marca" }).click();
  await page.getByRole("button", { name: "Importar briefing (JSON)" }).click();
  const json = { tipo: "marcas-hyper", marcas: [
    { cliente: "Outro Cliente", descricao: "Não é este" },
    { cliente: "Loja Exemplo", descricao: "Loja de roupas femininas", tomDeVoz: "Próximo", pilares: "Moda\nOfertas",
      datas: [{ quando: "20/01", nome: "Aniversário da loja" }], paleta: ["#C98A00"],
      escopo: [{ servico: "social media", frequencia: "semanal", quantidade: 3, quem: "hyper" }] }] };
  await page.fill("#briefing-json", "Pronto:\n```json\n" + JSON.stringify(json) + "\n```");
  const janela = page.locator(".modal").last();
  await expect(janela.locator("#briefing-bloco")).toHaveValue("1"); // achou o bloco pelo nome
  await expect(janela).toContainText("Vai para Loja Exemplo");
  await expect(janela).toContainText("20/01 Aniversário da loja");
  await janela.getByRole("button", { name: "Importar para esta marca" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/clientes"].loja.descricao)).toBe("Loja de roupas femininas");
  const loja = await page.evaluate(() => window.__store["espacos/hyper/clientes"].loja);
  expect(loja.datas).toEqual([{ nome: "Aniversário da loja", quando: "01-20" }]);
  expect(loja.cor).toBe("#C98A00");
  expect(loja.escopo).toEqual([{ servico: "Social media", frequencia: "Semanal", quantidade: "3", quem: "Hyper", obs: "" }]);
  expect(loja.servicos).toEqual(["Social media"]);
});

test("criativos: o post guarda os ids e abre só os dele; posts antigos são indexados", async ({ page }) => {
  await abrir(page, { extra: { tarefas: {
    p1: { titulo: "Post um", tipo: "Conteúdo", clienteId: "loja", statusConteudo: "producao", status: "andamento", dataPublicacao: dia(2), checklist: [] },
    p2: { titulo: "Post dois", tipo: "Conteúdo", clienteId: "loja", statusConteudo: "producao", status: "andamento", dataPublicacao: dia(3), checklist: [] },
    antigo: { titulo: "Post antigo", tipo: "Conteúdo", clienteId: "loja", statusConteudo: "producao", status: "andamento", dataPublicacao: dia(4), qtdArtes: 1, checklist: [] }
  } } });
  const r = await page.evaluate(async () => {
    const a = await import("/studio/js/arquivos.js");
    const db = await import("/studio/js/db.js");
    const img = "data:image/png;base64,iVBORw0KGgo=";
    await a.salvarArte("loja", "p1", img, { nome: "um-a" });
    await a.salvarArte("loja", "p1", img, { nome: "um-b" });
    await a.salvarArte("loja", "p2", img, { nome: "dois" });
    await db.salvarSub(a.caminhoArtes("loja"), { tarefaId: "antigo", dados: img, origem: "final" }, "arte-antiga");
    await db.atualizar("tarefas", "antigo", { artes: null, qtdArtes: 1 }); // como um post de antes desta versão
    await new Promise((ok) => setTimeout(ok, 300)); // a memória recebe a mudança
    const doP1 = (await a.listarArtesTarefa("loja", "p1")).map((x) => x.nome).sort();
    const idsP1 = window.__store["espacos/hyper/tarefas"].p1.artes;
    await a.excluirArte("loja", "p1", idsP1[0]);
    await a.indexarArtes();
    return { doP1, idsP1: idsP1.length, depois: window.__store["espacos/hyper/tarefas"].p1, antigo: window.__store["espacos/hyper/tarefas"].antigo.artes };
  });
  expect(r.doP1).toEqual(["um-a", "um-b"]);
  expect(r.idsP1).toBe(2);
  expect(r.depois).toMatchObject({ qtdArtes: 1 });
  expect(r.depois.artes).toHaveLength(1);
  expect(r.antigo).toEqual(["arte-antiga"]);
});

test("tráfego: sem aviso no Hoje (Beta), atraso no cartão e números da Meta no cartão e nos Relatórios", async ({ page }) => {
  // Facebook já conectado neste navegador e a Graph API simulada (cada campo pedido separado)
  await page.addInitScript(() => sessionStorage.setItem("hyper-meta", JSON.stringify({ token: "t", nome: "Teste", expira: Date.now() + 3600000 })));
  await abrir(page, { extra: {
    config: { meta: { appId: "123" } },
    contasAds: { c1: { clienteId: "loja", plataforma: "Meta Ads", idConta: "act_123", ativo: true, metaCusto: 30, nicho: "joalheria", concorrentes: "Joias Exemplo\n@ourofino" } },
    manutencoes: { m0: { clienteId: "loja", plataforma: "Meta Ads", data: dia(-20), acoes: "Troquei o criativo da campanha de conversas", resultados: "10 conversas" } }
  } });
  // depois do abrir: a rota da Meta fica por cima das rotas dos mocks
  const pedidos = [];
  const inicioMes = new Date().toISOString().slice(0, 7) + "-01";
  await page.route("https://exemplo.invalid/**", (route) => route.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64") }));
  await page.route("https://graph.facebook.com/**", (route) => {
    const url = new URL(route.request().url());
    const campo = url.searchParams.get("fields");
    const nivel = url.searchParams.get("level");
    const conv = (n) => [{ action_type: "onsite_conversion.messaging_conversation_started_7d", value: String(n) }];
    // Criativos (miniatura e texto)
    if (url.searchParams.get("ids")) return route.fulfill({ json: {
      ad1: { creative: { thumbnail_url: "https://exemplo.invalid/a.jpg", object_type: "VIDEO", body: "Venda seu ouro hoje" } },
      ad2: { creative: { object_type: "PHOTO", body: "Avaliação grátis" } }, ad3: { creative: { object_type: "PHOTO" } } } });
    // Por campanha / por anúncio: período atual x anterior
    if (nivel === "campaign" || nivel === "ad") {
      const atual = JSON.parse(url.searchParams.get("time_range")).until >= inicioMes;
      const linhas = nivel === "campaign"
        ? [{ campaign_id: "k1", campaign_name: "Conversas WhatsApp", spend: atual ? "600" : "500", impressions: "20000", reach: "8000", inline_link_clicks: "400", frequency: "2.5", actions: conv(atual ? 30 : 20) },
           { campaign_id: "k2", campaign_name: "Reconhecimento", spend: "400", impressions: "10000", reach: "5000", inline_link_clicks: "100", frequency: "2", actions: conv(atual ? 5 : 5) }]
        : [{ ad_id: "ad1", ad_name: "Vídeo depoimento", campaign_name: "Conversas WhatsApp", spend: "500", impressions: "15000", reach: "5000", inline_link_clicks: "300", frequency: "3", actions: conv(28) },
           { ad_id: "ad2", ad_name: "Foto balcão", campaign_name: "Reconhecimento", spend: "300", impressions: "8000", reach: "1500", inline_link_clicks: "80", frequency: "5.3", actions: conv(5) },
           { ad_id: "ad3", ad_name: "Carrossel antigo", campaign_name: "Conversas WhatsApp", spend: "200", impressions: "7000", reach: "4000", inline_link_clicks: "20", frequency: "1.7", actions: [] }];
      return route.fulfill({ json: { data: linhas } });
    }
    pedidos.push(campo);
    const valores = { spend: "1000.00", reach: "12000", impressions: "30000", clicks: "800",
      actions: [{ action_type: "lead", value: "50" }, { action_type: "onsite_conversion.messaging_conversation_started_7d", value: "20" }] };
    return route.fulfill({ json: { data: [{ [campo]: valores[campo] }] } });
  });
  await page.goto("/studio/#/hoje");
  await expect(page.locator("#conteudo")).toContainText("Hoje");
  await expect(page.locator(".faixa-alerta", { hasText: "tráfego" })).toHaveCount(0); // aviso desligado enquanto o Tráfego está em Beta

  await page.goto("/studio/#/trafego");
  await expect(page.locator(".cartao-cliente", { hasText: "Loja Exemplo" }).locator(".ultima-manutencao.alerta")).toHaveText("Última manutenção: " + dia(-20).slice(8, 10) + "/" + dia(-20).slice(5, 7) + " (20 dias)");
  const numeros = page.locator(".cartao-cliente", { hasText: "Loja Exemplo" }).locator(".numeros-anuncios");
  await expect(numeros).toContainText("R$ 1.000,00");
  await expect(numeros.locator(".numero-anuncio", { hasText: "Custo por lead" })).toContainText("R$ 20,00");
  await expect(numeros.locator(".numero-anuncio", { hasText: "Custo por conversa" })).toContainText("R$ 50,00");
  expect(new Set(pedidos)).toEqual(new Set(["spend", "reach", "impressions", "clicks", "actions"]));

  // Meta de custo da conta: conversa a R$ 50 > meta de R$ 30 → vermelho
  await expect(numeros.locator(".numero-anuncio.alerta", { hasText: "Custo por conversa" })).toHaveCount(1);

  // Registrar manutenção: números da Meta já preenchidos, com a fotografia por campanha
  await page.locator(".cartao-cliente", { hasText: "Loja Exemplo" }).getByRole("button", { name: "Registrar manutenção" }).click();
  await expect(page.locator(".modal .faixa-info")).toContainText("Números da Meta de");
  await expect(page.locator("#f-investimento")).toHaveValue("1000");
  await expect(page.locator("#f-resultados")).toHaveValue(/35 conversas · R\$\s28,57 por conversa · CTR 1,67%/);
  await page.fill("#f-acoes", "Pausei o carrossel antigo");
  await page.locator(".modal button[type=submit]").click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/manutencoes"]).find((m) => m.acoes === "Pausei o carrossel antigo")?.numeros?.campanhas?.length)).toBe(2);

  await page.goto("/studio/#/relatorios/loja");
  await expect(page.locator("#conteudo h2", { hasText: "Anúncios da Meta" })).toHaveCount(1);
  await expect(page.locator(".numeros-anuncios").first()).toContainText("Leads");
  // Campanhas e criativos: tabela com comparação, criativos com miniatura e selos
  const analise = page.locator(".analise-trafego");
  await expect(analise.locator(".tabela-campanhas tbody tr")).toHaveCount(2);
  await expect(analise.locator(".tabela-campanhas tbody tr").first()).toContainText("Conversas WhatsApp");
  await expect(analise.locator(".tabela-campanhas tbody tr").first()).toContainText("↑ 50%"); // 20 → 30 conversas
  await expect(analise.locator(".cartao-criativo")).toHaveCount(3);
  await expect(analise.locator(".cartao-criativo").first()).toContainText("Vídeo depoimento");
  await expect(analise.locator(".cartao-criativo").first().locator("img")).toHaveAttribute("src", "https://exemplo.invalid/a.jpg");
  await expect(analise.locator(".cartao-criativo", { hasText: "Vídeo depoimento" })).toContainText("🏆 Melhor custo");
  await expect(analise.locator(".cartao-criativo", { hasText: "Carrossel antigo" })).toContainText("💸 Gastou sem resultado");
  await expect(analise.locator(".cartao-criativo", { hasText: "Foto balcão" })).toContainText("😴 Cansando");
  // Anúncios do nicho: links da Biblioteca de Anúncios
  await analise.locator(".menu-nicho summary").click();
  await expect(analise.locator(".menu-nicho a", { hasText: "Concorrente: ourofino" })).toHaveAttribute("href", /ads\/library.*q=ourofino/);
  // ✨ Analisar com IA: o pedido leva campanhas, criativos e histórico; a resposta vira um registro de manutenção
  await analise.getByRole("button", { name: "✨ Analisar com IA" }).click();
  const janela = page.locator(".modal").last();
  await janela.locator("details summary", { hasText: "Ver o pedido" }).click();
  await expect(janela.locator(".pedido-ia")).toContainText("gestor de tráfego pago sênior");
  const pedido = await janela.locator(".pedido-ia").textContent();
  expect(pedido).toContain("Conversas WhatsApp");
  expect(pedido).toContain("Vídeo depoimento");
  expect(pedido).toContain("Troquei o criativo da campanha de conversas");
  expect(pedido).toContain("Meta de custo por conversa: R$ 30,00");
  await janela.locator("#ia-resposta").fill("[DIAGNÓSTICO]\nMelhorou.\n[TESTES]\nTestar 2 vídeos novos de depoimento.\n[ALERTAS]\nPausar o carrossel.");
  await janela.getByRole("button", { name: "Guardar no registro de manutenção" }).click();
  await expect(page.locator("#f-analise")).toHaveValue(/DIAGNÓSTICO\nMelhorou\./);
  await expect(page.locator("#f-proximosPassos")).toHaveValue("Testar 2 vídeos novos de depoimento.");
  await page.locator(".modal button[type=submit]").click();
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/manutencoes"]).find((m) => m.analise)?.numeros?.anuncios?.length)).toBe(3);
});

test("excluir um post pelo Produzir semana tira do card e do calendário, mesmo excluído antes com o mesmo id", async ({ page }) => {
  await abrir(page, { extra: {
    tarefas: {
      prod: { titulo: "Produzir semana — Loja Exemplo", tipo: "Produção", clienteId: "loja", prazo: dia(0), status: "a_fazer", semanaInicio: dia(2), rotina: "producao", checklist: [] },
      pA: { titulo: "Post que caiu", tipo: "Conteúdo", clienteId: "loja", formato: "Carrossel", rede: "Instagram", dataPublicacao: dia(3), prazo: dia(2), statusConteudo: "ideia", status: "a_fazer", checklist: [] },
      pB: { titulo: "Post que fica", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", rede: "Instagram", dataPublicacao: dia(4), prazo: dia(3), statusConteudo: "ideia", status: "a_fazer", checklist: [] }
    },
    // cópia antiga do mesmo post na lixeira (ele foi excluído e voltou com o mesmo id)
    lixeira: { "tarefas__pA": { colecao: "tarefas", idOriginal: "pA", dados: { titulo: "Post que caiu" }, clienteId: "loja", titulo: "Post que caiu", excluidoEm: 1, excluidoPorUid: "x" } }
  } });
  await page.goto("/studio/#/tarefas");
  await page.locator(".visoes-tarefas").getByRole("tab", { name: /Quadro/ }).click();
  await page.locator(".cartao-tarefa", { hasText: "Produzir semana" }).click();
  await expect(page.locator(".checklist-producao li")).toHaveCount(2);
  await page.locator(".item-producao", { hasText: "Post que caiu" }).click();
  await page.locator(".modal").last().getByRole("button", { name: "Excluir" }).click();
  await page.locator(".modal").last().getByRole("button", { name: "Confirmar" }).click();
  await expect.poll(() => page.evaluate(() => !!window.__store["espacos/hyper/tarefas"].pA)).toBe(false);
  // a cópia antiga continua; a nova tem nome próprio
  const copias = await page.evaluate(() => Object.keys(window.__store["espacos/hyper/lixeira"]).filter((k) => k.startsWith("tarefas__pA")));
  expect(copias.length).toBe(2);
  // Desfazer devolve o post e tira só a cópia nova
  await page.locator(".aviso").getByRole("button", { name: "Desfazer" }).click();
  await expect.poll(() => page.evaluate(() => !!window.__store["espacos/hyper/tarefas"].pA)).toBe(true);
  await expect.poll(() => page.evaluate(() => Object.keys(window.__store["espacos/hyper/lixeira"]).filter((k) => k.startsWith("tarefas__pA")))).toEqual(["tarefas__pA"]);
  // No calendário (no mês do post), excluir de novo também tira de lá
  await page.goto(`/studio/#/calendario/loja/${dia(3).slice(0, 7)}`);
  await page.locator(".chip-conteudo", { hasText: "Post que caiu" }).first().click();
  await page.locator(".modal").last().getByRole("button", { name: "Excluir" }).click();
  await page.locator(".modal").last().getByRole("button", { name: "Confirmar" }).click();
  await expect(page.locator(".chip-conteudo", { hasText: "Post que caiu" })).toHaveCount(0);
  await expect(page.locator(".chip-conteudo", { hasText: "Post que fica" }).first()).toBeVisible();
});

test("Hoje: quadros Atrasadas, Hoje (para hoje | concluídas), Próximos 7 dias e Pendências com pedido de acesso", async ({ page }) => {
  await abrir(page, { membros: {
    hyper: { nome: "Hyper", email: "hyper@x.com", papel: "admin", permissoes: [], status: "ativo" },
    novo: { nome: "Pessoa Nova", email: "nova@x.com", papel: "basico", permissoes: [], status: "pendente" } } });
  await page.goto("/studio/#/hoje");
  const numeros = page.locator(".resumo > .numero");
  await expect(numeros).toHaveCount(4);
  await expect(page.locator(".numero-duplo")).toContainText("Para hoje");
  await expect(page.locator(".numero-duplo")).toContainText("Feitas hoje");
  await expect(page.locator(".numero-pendencias strong")).toHaveText("1");
  await expect(page.locator("#menu > a", { hasText: "Hoje" }).locator(".menu-contador")).toHaveText("1");
  await page.locator(".numero-pendencias").click();
  const janela = page.locator(".modal").last();
  await expect(janela).toContainText("Pedidos de acesso (1)");
  await expect(janela).toContainText("Pessoa Nova");
  await janela.getByRole("link", { name: /Liberar em Usuários/ }).click();
  await expect(page).toHaveURL(/#\/usuarios/);
});

test("carrossel: criativos na ordem do post (com setas para reordenar) e todos no link de aprovação", async ({ page, context }) => {
  await abrir(page);
  const hoje = new Date().toISOString().slice(0, 10);
  // três imagens diferentes (cores distintas), anexadas em ordem
  await page.evaluate(async ({ hoje, cores }) => {
    const db = await import("/studio/js/db.js"); const a = await import("/studio/js/arquivos.js");
    await db.salvarComId("tarefas", "car", { titulo: "Carrossel da loja", tipo: "Conteúdo", clienteId: "grupo", formato: "Carrossel", rede: "Instagram", dataPublicacao: hoje, statusConteudo: "aprovacao", status: "andamento", copy: "Legenda", checklist: [] });
    await new Promise((ok) => setTimeout(ok, 200));
    const desenhar = (cor) => { const c = document.createElement("canvas"); c.width = c.height = 4; const x = c.getContext("2d"); x.fillStyle = cor; x.fillRect(0, 0, 4, 4); return c.toDataURL("image/png"); };
    for (const [i, cor] of cores.entries()) await a.salvarArte("grupo", "car", desenhar(cor), { nome: `lamina-${i + 1}` });
  }, { hoje, cores: ["#ff0000", "#00ff00", "#0000ff"] });
  // No post: na ordem anexada, numerados; a seta troca a 3ª com a 2ª
  await page.evaluate(async () => { const c = await import("/studio/js/views/componentes.js"); const db = await import("/studio/js/db.js"); c.abrirTarefa(db.porId("tarefas", "car")); });
  const figuras = page.locator(".modal .criativo");
  await expect(figuras).toHaveCount(3);
  expect(await figuras.locator("img").evaluateAll((l) => l.map((i) => i.alt))).toEqual(["lamina-1", "lamina-2", "lamina-3"]);
  await expect(figuras.nth(1).locator("figcaption")).toContainText("2 de 3");
  await page.getByRole("button", { name: "Mover o criativo 3 para a esquerda" }).click();
  await expect.poll(() => figuras.locator("img").evaluateAll((l) => l.map((i) => i.alt))).toEqual(["lamina-1", "lamina-3", "lamina-2"]);
  await page.keyboard.press("Escape");
  // Link: as 3 imagens, na nova ordem
  await page.evaluate(async () => { const a = await import("/studio/js/aprovacoes.js"); await a.gerarLinkAprovacao("grupo", new Date().toISOString().slice(0, 7)); });
  const link = await page.locator(".modal input[readonly]").inputValue();
  const token = link.split("t=")[1];
  expect(await page.evaluate((t) => window.__store["espacos/hyper/aprovacoes"][t].posts.find((p) => p.id === "car").qtdArtes, token)).toBe(3);
  const cliente = await context.newPage();
  await rotearMocks(cliente);
  await cliente.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  const post = cliente.locator("article.aprov-post", { hasText: "Carrossel da loja" });
  await expect(post.locator(".carrossel-trilho img")).toHaveCount(3);
  await expect(post.locator(".carrossel-contador")).toHaveText("1/3");
  const cores = await post.locator(".carrossel-trilho img").evaluateAll((l) => l.map((i) => {
    const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d"); x.drawImage(i, 0, 0, 1, 1); return Array.from(x.getImageData(0, 0, 1, 1).data.slice(0, 3)).map((v) => v > 128 ? 1 : 0).join("");
  }));
  expect(cores).toEqual(["100", "001", "010"]); // vermelho, azul, verde (a ordem arrumada no post)
  await post.getByRole("button", { name: "Próxima imagem" }).click();
  await expect(post.locator(".carrossel-contador")).toHaveText("2/3");
});

test("compromisso criado por mim aparece no Hoje (Minhas) e o ajuste do cliente some quando o post volta para aprovação", async ({ page }) => {
  await abrir(page, { extra: {
    // a conta do teste ("Hyper Estratégia Digital") é a 2ª da equipe: o padrão tem que ser ela, não a 1ª
    config: { equipe: { pessoas: [{ nome: "Outra Pessoa", email: "outra@x.com" }, { nome: "Hyper Estratégia Digital", email: "hyper@teste.com" }] } },
    compromissos: {
      antigo: { titulo: "Reunião de alinhamento", tipo: "Reunião", data: dia(4), hora: "10:00", duracao: 60, participantes: ["Outra Pessoa"], criadoPor: "Admin Teste" },
      deOutro: { titulo: "Call de outra pessoa", tipo: "Call", data: dia(2), hora: "09:00", duracao: 30, participantes: ["Outra Pessoa"], criadoPor: "Outra Pessoa" } },
    tarefas: { aj: { titulo: "Post com ajuste", tipo: "Conteúdo", clienteId: "loja", formato: "Estático", statusConteudo: "producao", status: "andamento", dataPublicacao: dia(5), prazo: dia(3), ajusteCliente: "Trocar a foto", checklist: [] } }
  } });
  const nome = await page.evaluate(async () => (await import("/studio/js/permissoes.js")).eu.nome);
  await page.evaluate(async (nome) => { const db = await import("/studio/js/db.js"); await db.atualizar("compromissos", "antigo", { criadoPor: nome }); }, nome);
  await page.goto("/studio/#/hoje");
  await page.getByRole("tab", { name: "Minhas" }).click();
  await expect(page.locator("#conteudo")).toContainText("Reunião de alinhamento"); // criei, mesmo sem estar nos participantes
  await expect(page.locator("#conteudo")).not.toContainText("Call de outra pessoa"); // "Minhas": só o que é meu
  // Novo compromisso já vem comigo como participante e guarda quem criou
  await page.evaluate(async () => { const c = await import("/studio/js/compromissos.js"); c.abrirCompromisso({}); });
  await page.fill("#f-titulo", "Reunião nova");
  await page.click(".modal button[type=submit]");
  await expect.poll(() => page.evaluate(() => Object.values(window.__store["espacos/hyper/compromissos"]).find((c) => c.titulo === "Reunião nova")?.criadoPor)).toBe(nome);
  const participantes = await page.evaluate(() => Object.values(window.__store["espacos/hyper/compromissos"]).find((c) => c.titulo === "Reunião nova").participantes);
  expect(participantes).toEqual([nome]);
  // Post volta para "Em aprovação": o pedido antigo do cliente some
  await page.evaluate(async () => { const c = await import("/studio/js/views/componentes.js"); const db = await import("/studio/js/db.js"); await c.mudarEtapa(db.porId("tarefas", "aj"), "aprovacao"); });
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/tarefas"].aj.ajusteCliente)).toBe("");
});

test("tabela de preços: colar a tabela (categorias e duas cidades) e o orçamento usa a cidade escolhida", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/financeiro");
  await page.getByRole("tab", { name: "⚙ Configurar" }).click();
  await page.getByRole("button", { name: "Colar tabela de preços" }).click();
  const tabela = [
    "Tabela fictícia de teste. Valores em reais.Estratégia",
    "Serviço\tUnidade\tCidade A\tCidade B",
    "Estudo inicial\tProjeto\t100\t120",
    "Consultoria\tHora\t50\t60",
    "Criação",
    "Explicação longa sobre a criação que não é um título, porque termina com ponto.",
    "Serviço\tUnidade\tCidade A\tCidade B",
    "Post com legenda\tConteúdo\t10\t10",
    "Identidade completa\tProjeto\t1.000\t1.200",
    "Gestão mensal*\tMensal\t200\t250",
    "Aplicativo\tProjeto\tSob consulta\tSob consulta",
    "Planos",
    "Contrato\tMeta ou Google\tMeta + Google",
    "Mensal avulso\tR$ 900/mês\tR$ 1.200/mês",
    "Anual\tR$ 500/mês\tR$ 800/mês"
  ].join("\n");
  await page.fill("#tabela-colada", tabela);
  await expect(page.locator(".previa-briefing")).toContainText("8 serviços em 3 categorias, com preços para Cidade A e Cidade B");
  // Os serviços padrão (sem preço) podem sair junto
  await expect(page.locator("label", { has: page.locator("#tirar-fora-da-tabela") })).toContainText("Inativar 6 serviços que não estão nesta tabela");
  await page.check("#tirar-fora-da-tabela");
  await page.getByRole("button", { name: "Aplicar e salvar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/config"].comercial?.tabelas)).toEqual(["Cidade A", "Cidade B"]);
  const servicos = await page.evaluate(() => window.__store["espacos/hyper/config"].comercial.servicos);
  const s = (n) => servicos.find((x) => x.nome === n);
  expect(s("Identidade completa")).toMatchObject({ categoria: "Criação", unidade: "Projeto", tipo: "unico", precos: { "Cidade A": 1000, "Cidade B": 1200 }, preco: 1000 });
  expect(s("Gestão mensal")).toMatchObject({ tipo: "mensal", precos: { "Cidade A": 200, "Cidade B": 250 } });
  expect(s("Aplicativo").sobConsulta).toBe(true);
  expect(s("Gestão Meta + Google · contrato anual")).toMatchObject({ categoria: "Planos", tipo: "mensal", trafego: true, precos: { "Cidade A": 800, "Cidade B": 800 } });
  expect(servicos.some((x) => /avulso/i.test(x.nome))).toBe(false);
  expect(servicos).toHaveLength(14); // os 6 padrão ficam, mas inativos (não são apagados)
  expect(servicos.filter((x) => x.status === "inativo")).toHaveLength(6);
  // Lista agrupada por categoria e com busca
  await expect(page.locator(".grupo-config h3", { hasText: "Criação (4)" })).toHaveCount(1);
  await expect(page.locator(".grupo-inativos > summary")).toContainText("Inativos (6)");
  await page.getByPlaceholder("Buscar serviço…").fill("consultoria");
  await expect(page.locator(".grupo-config .item-config")).toHaveCount(1);

  // Orçamento: escolhe a cidade e o preço segue a tabela
  await page.getByRole("tab", { name: "Orçamentos" }).click();
  await page.getByRole("button", { name: "+ Orçamento" }).click();
  await page.getByLabel("Serviço").first().selectOption("Identidade completa");
  await expect(page.getByLabel("Preço (R$)").first()).toHaveValue("1000");
  await expect(page.getByLabel("Serviço").first().locator("optgroup[label='Criação'] option", { hasText: "Identidade completa · R$ 1.000,00 / projeto" })).toHaveCount(1);
  await page.getByLabel("Tabela de preço").selectOption("Cidade B");
  await expect(page.getByLabel("Preço (R$)").first()).toHaveValue("1200");
});

test("catálogo: markdown, variações, a partir de, sob orçamento e terceiro; orçamento em duas linhas com acréscimo e margem", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/financeiro");
  await page.getByRole("tab", { name: "⚙ Configurar" }).click();
  await page.fill("#hora-referencia", "100");
  await page.getByRole("button", { name: "Colar tabela de preços" }).click();
  await page.fill("#tabela-colada", [
    "### CATEGORIA 01 — Produção",
    "| Serviço | Unidade | Região X | Região Y |",
    "|---|---|---:|---:|",
    "| Texto curto | Conteúdo | 20,00 | 20,00 |",
    "| Captação | Hora | 100,00 | 150,00 |",
    "| ↳ 1 hora | Hora | 100,00 | 150,00 |",
    "| ↳ Até 4 horas | Período | 300,00 | 450,00 |",
    "| Gestão mensal | Mês | 500,00 | 700,00 |",
    "| ↳ Mensal | Mês | 500,00 | 700,00 |",
    "| ↳ Anual | Mês | 400,00 | 600,00 |",
    "| Material especial | Projeto | A partir de 80,00 | A partir de 90,00 |",
    "| Vídeo completo | Projeto | Sob orçamento | Sob orçamento |",
    "| Cachê de parceiro (custo de terceiro) | Vídeo | 200,00 | 200,00 |"
  ].join("\n"));
  await expect(page.locator(".previa-briefing")).toContainText("6 serviços em 1 categoria, com preços para Região X e Região Y");
  await page.getByRole("button", { name: "Aplicar e salvar" }).click();
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/config"].comercial?.tabelas)).toEqual(["Região X", "Região Y"]);
  const cat = await page.evaluate(() => window.__store["espacos/hyper/config"].comercial.servicos);
  const S = (n) => cat.find((x) => x.nome === n);
  expect(S("Captação")).toMatchObject({ categoria: "Produção", variacaoPadrao: "1 hora", variacoes: [{ nome: "Até 4 horas", precos: { "Região X": 300, "Região Y": 450 } }] });
  expect(S("Gestão mensal")).toMatchObject({ tipo: "mensal", variacaoPadrao: "Mensal" });
  expect(S("Material especial")).toMatchObject({ tipoPreco: "a_partir", precos: { "Região X": 80, "Região Y": 90 } });
  expect(S("Vídeo completo").tipoPreco).toBe("sob_orcamento");
  expect(S("Cachê de parceiro (custo de terceiro)").terceiro).toBe(true);
  expect(cat.filter((x) => (x.status || "ativo") === "ativo").length).toBeGreaterThanOrEqual(6);

  // Orçamento: proposta mensal, região Y, variação anual, item em duas linhas, Obs: vira observação, terceiro e acréscimo
  await page.getByRole("tab", { name: "Orçamentos" }).click();
  await page.getByRole("button", { name: "+ Orçamento" }).click();
  await page.fill(".modal input[placeholder='Nome da empresa ou pessoa']", "Cliente fictício");
  await page.getByLabel("Tipo de proposta").selectOption("mensal");
  await page.getByLabel("Tabela de preço").selectOption("Região Y");
  const item = page.locator(".item-orcamento").first();
  await item.getByLabel("Serviço").selectOption("Gestão mensal");
  await expect(item.locator(".item-linha").getByLabel("Preço (R$)")).toHaveValue("700"); // preço na mesma linha do serviço
  await item.getByLabel("Variação").selectOption("Anual");
  await expect(item.getByLabel("Preço (R$)")).toHaveValue("600");
  await item.getByLabel("Entregas e observações").fill("Estratégia de campanhas\nRelatório mensal\nObs: Verba de anúncios não inclusa.");
  await expect(item.locator("textarea")).toHaveCount(1); // um campo só para entregas e observação
  await page.getByRole("button", { name: "+ Item" }).click();
  const texto = page.locator(".item-orcamento").nth(1);
  await texto.getByLabel("Serviço").selectOption("Texto curto");
  await texto.getByLabel("Quantidade").fill("4");
  await expect(texto.getByLabel("Cobrança")).toHaveValue("mensal"); // proposta mensal: item novo vem por mês
  await page.getByRole("button", { name: "+ Item" }).click();
  const cache = page.locator(".item-orcamento").nth(2);
  await cache.getByLabel("Serviço").selectOption("Cachê de parceiro (custo de terceiro)");
  await expect(cache.getByLabel("Cobrança")).toHaveValue("terceiro");
  await cache.getByLabel("Cobrança").selectOption("direto"); // pago direto pelo cliente: fora do total
  await page.getByLabel("Acréscimo (%)").fill("10");
  // 600 + 4×20 = 680, com 10% = 748/mês; o cachê fica fora
  await expect(page.locator(".totais-orcamento")).toContainText("R$ 748,00/mês");
  await expect(page.locator(".totais-orcamento")).toContainText("R$ 200,00 pagos direto pelo cliente");
  await expect(page.locator(".totais-orcamento .resumo-interno")).toContainText("Margem não calculada");
  await page.locator(".modal").getByRole("button", { name: "Salvar", exact: true }).click();
  const o = await page.evaluate(() => Object.values(window.__store["espacos/hyper/orcamentos"]).find((x) => x.para === "Cliente fictício"));
  expect(o).toMatchObject({ valorMensal: 748, acrescimo: 10, recorrente: true, tabela: "Região Y" });
  expect(o.itens[0]).toMatchObject({ variacao: "Anual", preco: 600, detalhes: ["Estratégia de campanhas", "Relatório mensal"], nota: "Verba de anúncios não inclusa." });
  expect(o.itens[2].terceiro).toBe("cliente");
});

/* ---------------- Landing page (raiz) e tela Site ---------------- */
// A landing lê o publicado pela API REST: aqui a resposta sai do mesmo banco falso (o que o painel gravou)
async function rotearLanding(page, site = {}) {
  await rotearMocks(page);
  await page.route("https://firestore.googleapis.com/**", (route) => {
    const url = new URL(route.request().url()), doc = site[url.pathname.split("/").pop()];
    if (!doc || !url.pathname.includes("(default)")) return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ json: { fields: Object.fromEntries(Object.entries(doc).map(([k, v]) => [k, typeof v === "string" ? { stringValue: v } : { integerValue: String(v) }])) } });
  });
}
const siteNoBanco = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("fake-fs-store"))["espacos/hyper/site"] || {});

test("landing: o index.html está em dia com o conteúdo padrão e não leva preço", async ({ page }) => {
  execFileSync(process.execPath, ["ferramentas/gerar-landing.mjs", "--conferir"], { stdio: "pipe" });
  const erros = [];
  page.on("pageerror", (e) => erros.push(String(e)));
  await rotearLanding(page);
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator(".produto")).toHaveCount(3);
  await expect(page.locator("body")).not.toContainText("R$");
  await expect(page.locator('a[href="/studio/"]').first()).toBeVisible();
  const rede = (nome) => page.locator(".redes").getByRole("link", { name: nome });
  await expect(rede("Instagram")).toHaveAttribute("href", "https://www.instagram.com/seja.hyper");
  await expect(rede("Facebook")).toHaveAttribute("href", "https://www.facebook.com/seja.hyper");
  await expect(rede("TikTok")).toHaveAttribute("href", "https://www.tiktok.com/@seja.hyper");
  await expect(rede("LinkedIn")).toHaveAttribute("href", "https://www.linkedin.com/company/seja.hyper");
  await expect(rede("WhatsApp")).toHaveAttribute("href", /^https:\/\/wa\.me\/55\d{11}\?text=/);
  for (const nome of ["instagram", "facebook", "tiktok", "linkedin", "whatsapp"]) expect((await page.request.get(`/landing/icones/${nome}.svg`)).ok()).toBe(true);
  await expect(page.locator(".rodape a", { hasText: "@gmail.com" })).toHaveAttribute("href", /^mailto:/);
  await expect(page.locator(".cookies, .abrir-cookies")).toHaveCount(0); // sem medição, nada a perguntar
  for (const largura of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width: largura, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
  }
  expect(erros).toEqual([]);
});

test("endereços antigos na raiz seguem para /studio (app, aprovação e proposta)", async ({ page }) => {
  await abrir(page);
  await page.goto("about:blank");
  await page.goto("/#/financeiro");
  await expect(page).toHaveURL(/\/studio\/#\/financeiro$/);
  await page.goto("/aprovar.html?t=abc");
  await expect(page).toHaveURL(/\/studio\/aprovar\.html\?t=abc$/);
  await page.goto("/proposta.html?t=abc");
  await expect(page).toHaveURL(/\/studio\/proposta\.html\?t=abc$/);
});

test("Site: edita com prévia ao vivo, publica sem levar o que está oculto e a landing mostra", async ({ page, context }) => {
  const erros = await abrir(page);
  await page.goto("/studio/#/site");
  const previa = page.frameLocator(".site-moldura iframe");
  await expect(previa.locator("h1")).toContainText("Sua empresa");

  // Campanha com preço e número
  await page.locator('[data-bloco="campanha"] .site-chave').check();
  await page.locator('[data-bloco="campanha"] input[type="date"]').fill(dia(5));
  const conteudo = page.locator('[data-bloco="produto:conteudo"]');
  await conteudo.locator("> summary").click();
  await conteudo.getByLabel("Valor", { exact: true }).fill("1234,5");
  await expect(previa.locator("#conteudo .preco")).toContainText("R$ 1.234,50");
  await expect(previa.locator("#conteudo .selo")).toBeVisible();
  await expect(page.locator(".site-faltas")).toContainText("Preço de Google Meu Negócio, Landing page");

  // Google oculto, com preço que não pode vazar; landing page com preço que nunca aparece
  const google = page.locator('[data-bloco="produto:google"]');
  await google.locator("> summary").click();
  await google.getByLabel("Valor", { exact: true }).fill("777");
  await google.getByLabel("Aparece no site").uncheck();
  const lp = page.locator('[data-bloco="produto:site"]');
  await lp.locator("> summary").click();
  await lp.getByLabel("Valor", { exact: true }).fill("888");
  await lp.getByLabel("Mostrar o preço").selectOption("nunca");
  await expect(previa.locator(".produto")).toHaveCount(2);

  // Tocar na prévia abre o campo certo
  await previa.locator(".rodape span").dispatchEvent("click"); // o Playwright erra o ponto dentro de um quadro reduzido; no navegador o toque acerta
  await page.getByLabel("WhatsApp com DDD").fill("(11) 90000-0000");
  await page.locator('[data-bloco="privacidade"] > summary').click();
  await page.getByLabel("Nome ou razão social").fill("Hyper Exemplo");
  await expect(page.locator(".site-faltas")).toBeHidden();

  // A tela não é refeita quando outros dados do app mudam (a prévia recarregaria)
  await page.locator(".site-moldura iframe").evaluate((f) => { f.dataset.marca = "mesma"; });
  await page.evaluate(() => window.dispatchEvent(new HashChangeEvent("hashchange")));
  await expect(page.locator(".site-moldura iframe")).toHaveAttribute("data-marca", "mesma");

  await page.locator(".site-barra").getByRole("button", { name: "Publicar" }).click();
  await page.locator(".modal").getByRole("button", { name: "Confirmar" }).click();
  await expect(page.locator(".site-situacao")).toContainText("Tudo publicado");
  const site = await siteNoBanco(page);
  expect(site.publicado.conteudo).not.toContain("777");
  expect(site.publicado.conteudo).not.toContain("888");
  expect(Object.keys(site.publicado).sort()).toEqual(["conteudo", "criadoEm", "publicadoEm"]);
  expect(site.rascunho.conteudo).toContain("777");

  // Visitante
  const visita = await context.newPage();
  await rotearLanding(visita, site);
  await visita.goto("/");
  await expect(visita.locator("#conteudo .preco")).toContainText("1.234");
  await expect(visita.locator("#google")).toHaveCount(0);
  await expect(visita.locator("#conteudo .botao")).toHaveAttribute("href", /^https:\/\/wa\.me\/5511900000000\?text=Oi/);

  // Rascunho novo, descartar e versões
  await page.locator('[data-bloco="topo"] > summary').click();
  await page.locator('[data-bloco="topo"]').getByLabel("Título").fill("<b>Outro</b> título");
  await expect(previa.locator("h1")).toHaveText("<b>Outro</b> título");
  await expect(page.locator(".site-situacao")).toContainText("Mudanças não publicadas");
  await page.getByRole("button", { name: "Descartar rascunho" }).click();
  await page.locator(".modal").getByRole("button", { name: "Confirmar" }).click();
  await expect(previa.locator("h1")).toContainText("Sua empresa");
  await expect(page.locator('[data-bloco="produto:google"] summary')).toContainText("777");
  await page.getByRole("button", { name: "Versões" }).click();
  await expect(page.locator(".modal .linha-tabela")).toHaveCount(1);
  expect(erros).toEqual([]);
});

test("Site: serviço novo com imagem enviada, ordem e campanha vencida", async ({ page, context }) => {
  const erros = await abrir(page);
  await page.goto("/studio/#/site");
  const previa = page.frameLocator(".site-moldura iframe");
  await page.getByRole("button", { name: "+ Novo serviço em destaque" }).click();
  const novo = page.locator('[data-bloco="produto:servico"]');
  await novo.getByLabel("Nome do serviço").fill("Serviço Exemplo");
  await novo.getByLabel("Título", { exact: true }).fill("Título exemplo");
  await novo.getByLabel("Valor", { exact: true }).fill("50");
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 1600; c.height = 800; const x = c.getContext("2d"); x.fillStyle = "red"; x.fillRect(0, 0, 1600, 800); return c.toDataURL("image/png").split(",")[1]; }), "base64");
  await novo.locator('input[type="file"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
  await expect(previa.locator("#servico.img-foto .dentro > img")).toHaveAttribute("src", /^data:image\/webp/);
  for (const n of [4, 3, 2]) await page.getByRole("button", { name: `Subir serviço em destaque ${n}` }).click();
  await expect(previa.locator(".produto").first()).toHaveAttribute("id", "servico");

  // Campanha vencida: volta sozinha para os títulos permanentes
  await page.locator('[data-bloco="campanha"] .site-chave').check();
  await page.locator('[data-bloco="campanha"] input[type="date"]').fill(dia(-2));
  await expect(page.locator(".site-faltas")).toContainText("A campanha já terminou");
  await expect(previa.locator("#conteudo h2")).toContainText("já está planejado");

  await expect(page.locator(".site-situacao")).toContainText("Rascunho salvo");
  await page.locator(".site-barra").getByRole("button", { name: "Publicar" }).click();
  await page.locator(".modal").getByRole("button", { name: "Confirmar" }).click();
  await expect(page.locator(".site-situacao")).toContainText("Tudo publicado");
  const visita = await context.newPage();
  await rotearLanding(visita, await siteNoBanco(page));
  await visita.goto("/");
  await expect(visita.locator("#servico .dentro > img")).toHaveAttribute("src", /^data:image\/webp/);
  await expect(visita.locator("#servico .preco")).toContainText("50");
  expect(erros).toEqual([]);
});

test("Site: só administrador vê a tela", async ({ page }) => {
  await abrir(page, { usuario: { uid: "ana", email: "ana@x.com", displayName: "Ana" }, membros: { ana: { nome: "Ana", email: "ana@x.com", papel: "basico", permissoes: ["conteudo"], status: "ativo" } } });
  await page.goto("/studio/#/site");
  await expect(page.locator(".tela-site")).toHaveCount(0);
  await expect(page.locator("#menu")).not.toContainText("Site");
});

test("Instagram da Hyper: o endereço antigo salvo no rodapé das propostas é trocado e o resto fica igual", async ({ page }) => {
  await abrir(page, { extra: { config: { comercial: { contratada: { nome: "Hyper Exemplo", instagram: "@hyper.estrategiadigital", cidade: "Cidade Exemplo" }, reserva: 10 } } } });
  await expect.poll(() => page.evaluate(() => window.__store["espacos/hyper/config"].comercial.contratada)).toEqual({ nome: "Hyper Exemplo", instagram: "@seja.hyper", cidade: "Cidade Exemplo" });
  expect(await page.evaluate(() => window.__store["espacos/hyper/config"].comercial.reserva)).toBe(10);
});

test("WhatsApp da landing: cada botão leva a mensagem do serviço dele", async ({ page }) => {
  await rotearLanding(page);
  await page.goto("/");
  const mensagem = async (alvo) => new URL(await page.locator(alvo).getAttribute("href")).searchParams.get("text");
  expect(await mensagem("#conteudo .botao")).toContain("pacote de conteúdo");
  expect(await mensagem("#google .botao")).toContain("Google Meu Negócio com QR Code");
  expect(await mensagem("#site .botao")).toContain("landing page personalizada");
  expect(await mensagem('.servico:has-text("Tráfego pago")')).toContain("tráfego pago");
  for (const a of [".fixo a", ".chamada .botao", '[data-edita="final"] .botao']) expect(await mensagem(a)).toContain("quero conversar sobre a minha empresa");
});

test("formulário da landing: confere os campos, grava o lead com a origem e ele aparece em Leads", async ({ page, context }) => {
  await rotearLanding(page);
  const fichas = [];
  let respostas = [409, 200]; // a primeira vaga do minuto está ocupada
  await page.route("https://firestore.googleapis.com/**/leads?**", (route) => {
    const status = respostas.shift() ?? 200;
    if (status === 200) fichas.push({ id: new URL(route.request().url()).searchParams.get("documentId"), campos: route.request().postDataJSON().fields });
    return route.fulfill({ status, json: {} });
  });
  await page.goto("/?utm_source=instagram&utm_campaign=fim-de-ano");
  await page.locator("#site .me-chama").click();
  const ficha = page.locator("form.ficha");
  await expect(ficha.locator("select")).toHaveValue("Landing page");
  await ficha.getByRole("button").click();
  await expect(ficha.locator(".erro")).toHaveText("Escreva o seu nome.");
  await ficha.getByLabel("Seu nome").fill("Pessoa Exemplo");
  await ficha.getByLabel("WhatsApp com DDD").fill("9000");
  await ficha.getByRole("button").click();
  await expect(ficha.locator(".erro")).toContainText("DDD");
  await ficha.getByLabel("WhatsApp com DDD").fill("(11) 90000-0000");
  await ficha.getByLabel("Conte um pouco").fill("=Quero um site");
  await ficha.getByRole("button").click();
  await expect(page.locator(".ficha.ok")).toContainText("Recebemos o seu contato");
  const conversa = new URL(await page.locator(".ficha.ok a").getAttribute("href")).searchParams.get("text");
  expect(conversa).toContain("Sou Pessoa Exemplo");
  expect(conversa).toContain("Landing page");
  expect(fichas).toHaveLength(1);
  expect(fichas[0].id).toMatch(/^\d{8}-\d$/);
  const lead = Object.fromEntries(Object.entries(fichas[0].campos).map(([k, v]) => { const [[tipo, x]] = Object.entries(v); return [k, tipo === "integerValue" ? Number(x) : x]; }));
  expect(Object.keys(lead).sort()).toEqual(["aparelho", "avisado", "campanha", "criadoEm", "interesse", "mensagem", "nome", "origem", "status", "whatsapp"]);
  expect(lead).toMatchObject({ origem: "instagram", campanha: "fim-de-ano", interesse: "Landing page", status: "novo", avisado: false });

  // No Studio: menu, pendências, conversa pronta, orçamento e planilha
  const studio = await context.newPage();
  const erros = await abrir(studio, { extra: { leads: { [fichas[0].id]: lead } } });
  await expect(studio.locator("#menu > a", { hasText: "Leads" }).locator(".menu-contador")).toHaveText("1");
  await expect(studio.locator(".numero-pendencias")).toContainText("1 lead novo");
  await studio.goto("/studio/#/leads");
  const cartao = studio.locator(".lead");
  await expect(cartao).toContainText("Instagram");
  expect(new URL(await cartao.getByRole("link", { name: /Chamar/ }).getAttribute("href")).searchParams.get("text")).toContain("Oi, Pessoa! Aqui é da Hyper.");
  const [planilha] = await Promise.all([studio.waitForEvent("download"), studio.getByRole("button", { name: "Baixar planilha" }).click()]);
  expect(readFileSync(await planilha.path(), "utf8")).toContain('"\'=Quero um site"');
  await cartao.getByRole("button", { name: "Fazer orçamento" }).click();
  await expect(studio.locator(".modal").getByPlaceholder("Nome da empresa ou pessoa")).toHaveValue("Pessoa Exemplo");
  await studio.keyboard.press("Escape");
  await studio.goto("/studio/#/hoje");
  await studio.goto("/studio/#/leads");
  await cartao.locator("select").selectOption("cliente");
  await expect(cartao.getByRole("button", { name: "Cadastrar cliente" })).toBeVisible();
  await expect(studio.locator("#menu > a", { hasText: "Leads" }).locator(".menu-contador")).toHaveCount(0);
  expect(erros).toEqual([]);
});

test("formulário da landing: se não der para gravar, oferece o WhatsApp sem perder o que foi escrito", async ({ page }) => {
  await rotearLanding(page);
  await page.route("https://firestore.googleapis.com/**/leads?**", (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto("/");
  const ficha = page.locator("form.ficha");
  await ficha.getByLabel("Seu nome").fill("Pessoa Exemplo");
  await ficha.getByLabel("WhatsApp com DDD").fill("11900000000");
  await ficha.getByRole("button").click();
  await expect(ficha.locator(".erro a")).toHaveAttribute("href", /^https:\/\/wa\.me\/55\d+\?text=/);
  await expect(ficha.getByLabel("Seu nome")).toHaveValue("Pessoa Exemplo");
});

test("cookies: nada é medido antes do aceite, recusar vale e dá para mudar de ideia", async ({ page }) => {
  const { PADRAO } = await import("../public/landing/conteudo.js");
  const conteudo = JSON.stringify({ ...PADRAO, rastreio: { pixel: "1234567890", google: "G-EXEMPLO1" }, privacidade: { responsavel: "Hyper <Exemplo>", documento: "" } });
  await rotearLanding(page, { publicado: { conteudo } });
  const medidos = [];
  for (const site of ["https://connect.facebook.net/**", "https://www.googletagmanager.com/**"])
    await page.route(site, (route) => { medidos.push(new URL(route.request().url()).host); return route.fulfill({ contentType: "text/javascript", body: "" }); });
  await page.goto("/");
  await expect(page.locator(".cookies")).toBeVisible();
  expect(medidos).toEqual([]);
  await page.getByRole("button", { name: "Recusar" }).click();
  await page.reload();
  await expect(page.locator(".abrir-cookies")).toBeVisible();
  await expect(page.locator(".cookies")).toHaveCount(0);
  expect(medidos).toEqual([]);
  await page.locator(".abrir-cookies").click();
  await page.getByRole("button", { name: "Aceitar" }).click();
  await expect.poll(() => [...medidos].sort()).toEqual(["connect.facebook.net", "www.googletagmanager.com"]);
  await page.goto("/privacidade/");
  await expect(page.locator(".politica")).toContainText("Pixel da Meta");
  await expect(page.locator(".politica")).toContainText("Hyper <Exemplo>");
});

test("política de privacidade: abre pela landing e cabe no celular", async ({ page }) => {
  await rotearLanding(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.locator(".ficha small a").click();
  await expect(page.locator("h1")).toHaveText("Política de privacidade");
  await expect(page.locator(".politica")).toContainText("Não usamos cookies de anúncios");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

/* ---------------- Melhorias de uso (dezembro de 2026) ---------------- */
test("janela com texto não salvo pergunta antes de fechar (Esc, fora, ✕ e Cancelar)", async ({ page }) => {
  const erros = await abrir(page);
  const copia = () => page.evaluate(() => window.__store["espacos/hyper/tarefas"].p1.copy);
  await page.goto("/studio/#/tarefa/p1");
  const janela = page.locator(".modal").first();
  await expect(janela).toBeVisible();
  await page.keyboard.press("Escape"); // nada mexido: fecha direto
  await expect(page.locator(".modal")).toHaveCount(0);
  await page.goto("/studio/#/tarefa/p1");
  await abaPost(page, "Texto");
  await page.fill("#f-copy", "Texto que não pode se perder");
  const continuar = page.getByRole("button", { name: "Continuar editando" });
  for (const tentar of [() => page.keyboard.press("Escape"), () => page.mouse.click(5, 300), () => janela.getByRole("button", { name: "Fechar" }).click(), () => janela.getByRole("button", { name: "Cancelar" }).click()]) {
    await tentar();
    await continuar.click();
    await expect(page.locator("#f-copy")).toHaveValue("Texto que não pode se perder");
  }
  await janela.getByRole("button", { name: "Salvar" }).click(); // salvar não pergunta
  await expect(page.locator(".modal")).toHaveCount(0);
  expect(await copia()).toBe("Texto que não pode se perder");
  await page.goto("/studio/#/hoje");
  await page.goto("/studio/#/tarefa/p1");
  await abaPost(page, "Texto");
  await page.fill("#f-copy", "Rascunho");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Fechar sem salvar" }).click();
  await expect(page.locator(".modal")).toHaveCount(0);
  expect(await copia()).toBe("Texto que não pode se perder");
  expect(erros).toEqual([]);
});

test("post em três abas: campo obrigatório vazio leva para a aba dele; tarefa comum não tem abas", async ({ page }) => {
  await abrir(page);
  await page.goto("/studio/#/tarefa/p1");
  await page.fill("#f-titulo", "");
  await abaPost(page, "Tarefa");
  await expect(page.locator("#f-titulo")).toBeHidden();
  await page.locator(".modal").getByRole("button", { name: "Salvar" }).click();
  await expect(page.locator("#f-titulo")).toBeVisible();
  await page.fill("#f-titulo", "Com título");
  await page.locator(".modal").getByRole("button", { name: "Salvar" }).click();
  await expect(page.locator(".modal")).toHaveCount(0);
  await page.goto("/studio/#/hoje");
  await page.goto("/studio/#/tarefa/t1");
  await expect(page.locator("#f-prazo")).toBeVisible();
  await expect(page.locator(".abas-form")).toBeHidden();
});

test("mudar o nome em Minha conta leva junto tarefas, compromissos, rotinas e o arquivo", async ({ page }) => {
  const membros = { hyper: { nome: "Nome Antigo", email: "hyper@exemplo.com", papel: "admin", status: "ativo" }, bia: { nome: "Bia Exemplo", email: "bia@exemplo.com", papel: "basico", permissoes: ["conteudo"], status: "ativo" } };
  const erros = await abrir(page, { membros, extra: {
    tarefas: { m1: { titulo: "Minha", tipo: "Outro", status: "a_fazer", prazo: dia(0), responsavel: "Nome Antigo", checklist: [] }, m2: { titulo: "Da Bia", tipo: "Outro", status: "a_fazer", prazo: dia(0), responsavel: "Bia Exemplo", checklist: [] } },
    tarefasArquivo: { a1: { titulo: "Velha", tipo: "Outro", status: "concluido", responsavel: "Nome Antigo" } },
    compromissos: { c1: { titulo: "Reunião", data: dia(1), participantes: ["Nome Antigo", "Bia Exemplo"], criadoPor: "Nome Antigo" } },
    recorrencias: { r1: { titulo: "Rotina", modelo: "livre", frequencia: "mensal", diaMes: 28, responsavel: "Nome Antigo", ativa: false } }
  } });
  await page.goto("/studio/#/conta");
  await page.fill("#conta-nome", "Bia Exemplo");
  await page.getByRole("button", { name: "Salvar nome" }).click();
  await expect(page.locator(".aviso").last()).toContainText("Já existe alguém");
  await page.fill("#conta-nome", "Nome Novo");
  await page.getByRole("button", { name: "Salvar nome" }).click();
  await expect(page.locator(".aviso").last()).toContainText("Nome salvo.");
  const s = await page.evaluate(() => window.__store);
  expect(s[`${E}/tarefas`].m1.responsavel).toBe("Nome Novo");
  expect(s[`${E}/tarefas`].m2.responsavel).toBe("Bia Exemplo");
  expect(s[`${E}/tarefasArquivo`].a1.responsavel).toBe("Nome Novo");
  expect(s[`${E}/compromissos`].c1).toMatchObject({ participantes: ["Nome Novo", "Bia Exemplo"], criadoPor: "Nome Novo", titulo: "Reunião" });
  expect(s[`${E}/recorrencias`].r1.responsavel).toBe("Nome Novo");
  expect(s[`${E}/membros`].hyper).toMatchObject({ nome: "Nome Novo", papel: "admin", email: "hyper@exemplo.com" });
  await page.goto("/studio/#/hoje");
  await page.getByRole("tab", { name: "Minhas" }).click();
  await expect(page.locator("#conteudo")).toContainText("Minha");
  await expect(page.locator("#conteudo")).not.toContainText("Da Bia");
  expect(erros).toEqual([]);
});

test("Hoje já conta a mensalidade do mês sem abrir o Financeiro; no celular, as partes começam fechadas", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await expect.poll(() => page.evaluate((m) => window.__store["espacos/hyper/financeiro"]?.[`mens-grupo-${m}`]?.valor, MES)).toBe(2000);
  const receber = page.locator("details.parte-hoje", { hasText: "A receber este mês" });
  await expect(receber).not.toHaveAttribute("open");
  await receber.locator("summary").click();
  await expect(receber).toContainText("2.000,00");
  await expect(receber).toHaveAttribute("open");
  await page.reload();
  await expect(receber).toHaveAttribute("open"); // a escolha fica
});

test("portal: revisão com a legenda editada vira aprovação com sugestão e a equipe decide em Pendências", async ({ page, context }) => {
  const membros = { cli: { nome: "Cliente Exemplo", email: "cli@exemplo.com", papel: "cliente", acessoClientes: "alguns", clientes: ["loja"], status: "ativo" }, hyper: { nome: "Hyper Exemplo", email: "hyper@exemplo.com", papel: "admin", status: "ativo" } };
  await abrir(page, { usuario: { uid: "cli", email: "cli@exemplo.com", displayName: "Cliente Exemplo" }, membros, extra: { tarefas: {
    pa: { titulo: "Post para aprovar", tipo: "Conteúdo", clienteId: "loja", status: "andamento", statusConteudo: "aprovacao", formato: "Estático", rede: "Instagram", dataPublicacao: dia(3), copy: "Legenda da equipe", checklist: [] } } }, semMenu: true });
  await page.locator(".portal-post", { hasText: "Post para aprovar" }).getByRole("button", { name: "Pedir revisão" }).click();
  await page.getByRole("button", { name: "Enviar revisão" }).click();
  await expect(page.locator(".aviso").last()).toContainText("edite a legenda");
  await page.fill("#f-legenda", "Legenda do cliente");
  await page.getByRole("button", { name: "Enviar revisão" }).click();
  await expect(page.locator(".modal")).toHaveCount(0);
  const post = await page.evaluate(() => JSON.parse(localStorage.getItem("fake-fs-store"))["espacos/hyper/tarefas"].pa);
  expect(post).toMatchObject({ statusConteudo: "aprovado", copy: "Legenda da equipe", respostaCliente: { status: "aprovado", copyNova: "Legenda do cliente", nome: "Cliente Exemplo" } });
  // Nem leads nem o site aparecem para o cliente
  for (const rota of ["leads", "site"]) { await page.goto(`/studio/#/${rota}`); await expect(page.locator(".leads, .tela-site")).toHaveCount(0); }
  await expect(page.locator("#menu")).not.toContainText("Leads");
  const equipe = await context.newPage();
  await abrir(equipe);
  await equipe.locator(".numero-pendencias").click();
  await expect(equipe.locator(".comparar-legendas")).toContainText("Legenda do cliente");
  await equipe.getByRole("button", { name: "Usar a do cliente" }).click();
  await expect.poll(() => equipe.evaluate(() => window.__store["espacos/hyper/tarefas"].pa.copy)).toBe("Legenda do cliente");
});

test("Site: clientes e a pessoa vêm do Studio, viram logo ou citação, e nada vai ao ar sem publicar", async ({ page, context }) => {
  const ponto = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const membros = { hyper: { nome: "Pessoa Exemplo", email: "hyper@exemplo.com", papel: "admin", status: "ativo", foto: ponto } };
  const erros = await abrir(page, { membros, extra: { clientes: { loja: { nome: "Loja Exemplo", ativo: true, cor: "#C98A00", logo: ponto }, grupo: { nome: "Grupo Exemplo", ativo: true, cor: "#16626A" } } } });
  await page.goto("/studio/#/site");
  const previa = page.frameLocator(".site-moldura iframe");
  await expect(previa.locator("h1")).toBeVisible();
  await expect(previa.locator("#clientes")).toHaveCount(0);
  await page.locator('[data-bloco="clientes"] > summary').click();
  await page.getByRole("button", { name: "Escolher dos clientes do Studio" }).click();
  const escolha = page.locator(".site-escolha label");
  await expect(escolha.first()).toContainText("Loja Exemplo"); // com logo vem primeiro
  await expect(escolha.first()).toContainText("confirme antes");
  await escolha.first().locator("input").check();
  await page.getByRole("button", { name: "Pôr na página" }).click();
  await expect(previa.locator("#clientes .logos li")).toContainText("Loja Exemplo");
  await expect(previa.locator("#clientes .logos img")).toHaveAttribute("src", /^data:image/);
  await page.getByLabel("Depoimento (palavras do cliente)").fill("Frase de exemplo.");
  await page.getByLabel("Quem disse").fill("Pessoa Cliente");
  await expect(previa.locator("#clientes blockquote")).toHaveText("Frase de exemplo.");
  await expect(previa.locator("#clientes .logos")).toHaveCount(0);
  await page.locator('[data-bloco="sobre"] > summary').click();
  await page.getByRole("button", { name: "Usar o meu perfil do Studio" }).click();
  await page.locator(".site-escolha button", { hasText: "Pessoa Exemplo" }).click();
  await expect(previa.locator(".pessoa")).toContainText("Pessoa Exemplo");
  await expect(previa.locator(".pessoa img")).toHaveAttribute("src", /^data:image/);
  await expect(page.locator(".site-situacao")).toContainText("Rascunho salvo");
  expect((await siteNoBanco(page)).publicado).toBeUndefined();
  await page.locator(".site-barra").getByRole("button", { name: "Publicar" }).click();
  await page.locator(".modal").getByRole("button", { name: "Confirmar" }).click();
  await expect(page.locator(".site-situacao")).toContainText("Tudo publicado");
  const site = await siteNoBanco(page);
  for (const id of JSON.parse(site.rascunho.conteudo).clientes.itens.map((i) => i.imagem)) expect(site[id]?.dados).toMatch(/^data:image/); // a faxina não apaga as usadas
  const visita = await context.newPage();
  await rotearLanding(visita, site);
  await visita.goto("/");
  await expect(visita.locator("#clientes figcaption img")).toHaveAttribute("src", /^data:image/);
  await visita.setViewportSize({ width: 360, height: 740 });
  expect(await visita.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(erros).toEqual([]);
});

/* ---------------- Tamanho da tela e aviso de lead (dezembro de 2026) ---------------- */
test("tamanho da tela: abre compacto no computador, cabe na janela, dá para mudar e o celular não muda", async ({ page }) => {
  const erros = await abrir(page);
  const escala = () => page.evaluate(() => Number(getComputedStyle(document.documentElement).zoom));
  expect(await escala()).toBe(0.8);
  // O menu ocupa a altura exata da janela e nada vaza para os lados
  const medidas = () => page.evaluate(() => ({ menu: Math.round(document.querySelector(".lateral-menu").getBoundingClientRect().height), janela: innerHeight, sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  let m = await medidas();
  expect(m.menu).toBe(m.janela); expect(m.sobra).toBeLessThanOrEqual(0);
  await page.goto("/studio/#/conta");
  await page.getByRole("button", { name: "Grande", exact: true }).click();
  expect(await escala()).toBe(1);
  await page.reload();
  await expect(page.getByRole("button", { name: "Grande", exact: true })).toHaveClass(/ativa/);
  expect(await escala()).toBe(1);
  m = await medidas();
  expect(m.menu).toBe(m.janela);
  await page.getByRole("button", { name: "Compacto", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await escala()).toBe(1);
  await expect(page.locator(".escolha-tela")).toBeHidden();
  expect(erros).toEqual([]);
});

test("Pendências: um resumo comprido quebra a linha dentro do quadro", async ({ page }) => {
  await abrir(page, { extra: { leads: { a: { nome: "Pessoa Um", whatsapp: "11900000000", status: "novo", criadoEm: 1 }, b: { nome: "Pessoa Dois", whatsapp: "11900000000", status: "novo", criadoEm: 2 } } } });
  const quadro = page.locator(".numero-pendencias");
  await quadro.locator("small").evaluate((e) => { e.textContent = "2 leads novos · 12 respostas de cliente · 2 orçamentos sem retorno · 1 pedido de acesso"; });
  const { texto, caixa } = await quadro.evaluate((q) => ({ texto: q.querySelector("small").getBoundingClientRect().right, caixa: q.getBoundingClientRect().right }));
  expect(texto).toBeLessThanOrEqual(caixa);
  expect(await quadro.evaluate((q) => q.scrollWidth - q.clientWidth)).toBeLessThanOrEqual(1);
});

test("lead novo: avisa na hora com o app aberto; ao ver, o aviso sai e a situação continua Novo", async ({ page }) => {
  const erros = await abrir(page, { extra: { leads: { velho: { nome: "Pessoa Antiga", whatsapp: "11900000000", interesse: "Landing page", status: "novo", criadoEm: 1 } } } });
  const contador = page.locator("#menu > a", { hasText: "Leads" }).locator(".menu-contador");
  await expect(contador).toHaveText("1");
  await expect(page.locator(".aviso")).toHaveCount(0); // quem já estava lá não dispara aviso na tela
  await page.evaluate(async () => { const db = await import("/studio/js/db.js"); await db.salvarComId("leads", "agora", { nome: "Pessoa Nova", whatsapp: "11900000000", interesse: "Google Meu Negócio", status: "novo", avisado: false, criadoEm: Date.now() + 1000 }); });
  await expect(page.locator(".aviso")).toContainText("Lead novo: Pessoa Nova");
  await expect(contador).toHaveText("2");
  await page.locator(".aviso").getByRole("button", { name: "Ver" }).click();
  await expect(page).toHaveURL(/#\/leads/);
  await expect(contador).toHaveCount(0);
  await expect(page.locator(".lead")).toHaveCount(2);
  const leads = await page.evaluate(() => window.__store["espacos/hyper/leads"]);
  expect(leads.agora).toMatchObject({ status: "novo", vistoPor: ["hyper"] });
  expect(leads.velho).toMatchObject({ status: "novo", vistoPor: ["hyper"] });
  await page.goto("/studio/#/hoje");
  await expect(page.locator(".numero-pendencias")).not.toContainText("lead");
  expect(erros).toEqual([]);
});

test("Hoje: tocar num número leva à lista; zerado não é botão", async ({ page }) => {
  const atrasada = (n) => ({ titulo: `Atrasada ${n}`, tipo: "Outro", status: "a_fazer", prazo: dia(-n), checklist: [] });
  const erros = await abrir(page, { extra: { tarefas: { ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`a${n}`, atrasada(n)])),
    s1: { titulo: "Da semana", tipo: "Outro", status: "a_fazer", prazo: dia(3), checklist: [] }, f1: { titulo: "Já feita", tipo: "Outro", status: "concluido", prazo: dia(0), concluidoEm: dia(0), checklist: [] } } } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const resumo = page.locator(".resumo");
  await expect(page.locator(".cartao-tarefa", { hasText: "Atrasada" })).toHaveCount(5);
  await resumo.getByRole("button", { name: "Atrasadas" }).click();
  await expect(page.locator(".cartao-tarefa", { hasText: "Atrasada" })).toHaveCount(8);
  await expect(page.locator("#hoje-atrasadas")).toBeInViewport();
  const semana = page.locator("#hoje-semana");
  await expect(semana).not.toHaveAttribute("open");
  await resumo.getByRole("button", { name: "Próximos 7 dias" }).click();
  await expect(semana).toHaveAttribute("open");
  await expect(semana.locator(".cartao-tarefa", { hasText: "Da semana" })).toBeInViewport();
  await resumo.getByRole("button", { name: "Para hoje" }).click();
  await expect(page.locator("#hoje-hoje")).toBeInViewport();
  await page.locator(".cartao-tarefa", { hasText: "Revisar campanhas" }).getByRole("button", { name: "Concluir tarefa" }).click();
  await expect(resumo.getByRole("button", { name: "Para hoje" })).toHaveCount(0); // zerou: vira só informação
  await expect(resumo).toContainText("Para hoje");
  await resumo.getByRole("button", { name: "Feitas hoje" }).click();
  await page.locator(".modal .cartao-tarefa", { hasText: "Já feita" }).locator(".cartao-titulo").click();
  await expect(page.locator(".modal #f-titulo")).toHaveValue("Já feita"); // abre a tarefa no lugar da lista
  await expect(page.locator(".modal")).toHaveCount(1);
  expect(erros).toEqual([]);
});

test("cartão de post mostra só a etapa; tarefa comum continua com Em andamento", async ({ page }) => {
  await abrir(page, { extra: { tarefas: { p: { titulo: "Um post", tipo: "Conteúdo", clienteId: "loja", status: "andamento", statusConteudo: "aprovacao", formato: "Estático", prazo: dia(0), dataPublicacao: dia(2), checklist: [] }, t: { titulo: "Uma tarefa", tipo: "Outro", status: "andamento", prazo: dia(0), checklist: [] } } } });
  const post = page.locator(".cartao-tarefa", { hasText: "Um post" });
  await expect(post).toContainText("Em aprovação");
  await expect(post).not.toContainText("Em andamento");
  await expect(page.locator(".cartao-tarefa", { hasText: "Uma tarefa" })).toContainText("Em andamento");
});

test("lead parado há 2 dias: lembra uma vez, mesmo já visto, e não insiste", async ({ page }) => {
  const DIA = 86400000;
  const lead = (nome, dias, mais = {}) => ({ nome, whatsapp: "11900000000", interesse: "Landing page", status: "novo", criadoEm: Date.now() - dias * DIA, vistoPor: ["hyper"], ...mais });
  const erros = await abrir(page, { extra: { leads: { parado: lead("Pessoa Parada", 3), recente: lead("Pessoa Recente", 1), lembrado: lead("Pessoa Lembrada", 5, { lembradoPor: ["hyper"] }), chamado: lead("Pessoa Chamada", 4, { status: "conversa" }) } } });
  const contador = page.locator("#menu > a", { hasText: "Leads" }).locator(".menu-contador");
  await expect(contador).toHaveText("1");
  await expect(page.locator(".numero-pendencias")).toContainText("1 lead sem contato");
  await page.locator(".numero-pendencias").click();
  await expect(page.locator(".modal")).toContainText("Leads sem contato (1)");
  await expect(page.locator(".modal")).toContainText("Pessoa Parada");
  await page.locator(".modal").getByRole("link", { name: /Chamar em Leads/ }).click();
  await expect(contador).toHaveCount(0);
  await expect(page.locator(".lead", { hasText: "Pessoa Parada" })).toContainText("há 3 dias sem contato");
  await expect(page.locator(".lead", { hasText: "Pessoa Chamada" })).not.toContainText("sem contato");
  expect(await page.evaluate(() => window.__store["espacos/hyper/leads"].parado)).toMatchObject({ status: "novo", lembradoPor: ["hyper"], vistoPor: ["hyper"] });
  await page.reload();
  await expect(page.locator(".lead")).toHaveCount(4);
  await expect(contador).toHaveCount(0);
  expect(erros).toEqual([]);
});
