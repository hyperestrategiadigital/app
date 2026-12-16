// O Hyper Studio mudou para /studio e tem lá o próprio service worker. Este só desliga o antigo, da raiz,
// para a landing page nunca abrir com arquivos guardados do app.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((nomes) => Promise.all(nomes.filter((n) => /^hyper-studio-v([0-9]|1[0-2])$/.test(n)).map((n) => caches.delete(n))))
    .then(() => self.registration.unregister())
));
