(() => {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const base = new URL('.', document.currentScript.src);
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('sw.js', base), { scope: base.pathname })
      .catch(() => console.info('Memoria: Installation derzeit ohne Offline-Hinweis. Im Browser weiter nutzbar.'));
  });
})();
