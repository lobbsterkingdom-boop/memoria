/* Memoria web install/help UI. Self-contained, no network calls. */
(function () {
  'use strict';
  if (window.__memInstall) return; window.__memInstall = true;
  var script = document.currentScript;
  var base = new URL('.', (script && script.src) || (location.origin + '/memoria/install.js')).href;
  var ICON = new URL('icons/icon-512-brain.png', base).href;
  var KEY = 'memoria.install.dismissed';
  var deferred = null;

  function standalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/.test(ua);

  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; syncPrompt(); });
  window.addEventListener('appinstalled', function () { deferred = null; if (fab) fab.hidden = true; if (dlg && dlg.open) close(); });

  var fab, dlg, promptBtn, lastFocus;
  var X = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }

  function build() {
    if (standalone()) return;
    fab = el('<button type="button" id="mem-install-fab" aria-haspopup="dialog" aria-controls="mem-install-dialog"><img alt="" src="' + ICON + '"><span class="mem-i-fab-label">App installieren</span></button>');
    fab.setAttribute('aria-label', 'App installieren – Anleitung öffnen');
    if (store(KEY) === '1') fab.classList.add('mem-i-mini');
    fab.addEventListener('click', open);

    var ios = '<section class="mem-i-sec' + (isIOS ? ' mem-i-here' : '') + '" aria-labelledby="mem-i-ios"><h3 id="mem-i-ios">iPhone und iPad <span class="mem-i-tag">Safari</span></h3><ol>' +
      '<li>Seite in <span class="mem-i-kbd">Safari</span> öffnen.</li><li>Unten auf <span class="mem-i-kbd">Teilen</span> tippen (Quadrat mit Pfeil nach oben).</li>' +
      '<li><span class="mem-i-kbd">Zum Home-Bildschirm</span> wählen.</li><li>Mit <span class="mem-i-kbd">Hinzufügen</span> bestätigen.</li></ol></section>';
    var android = '<section class="mem-i-sec' + (isAndroid ? ' mem-i-here' : '') + '" aria-labelledby="mem-i-and"><h3 id="mem-i-and">Android <span class="mem-i-tag">Chrome</span></h3><ol>' +
      '<li>Seite in <span class="mem-i-kbd">Chrome</span> öffnen.</li><li>Oben rechts das <span class="mem-i-kbd">Menü</span> (drei Punkte) öffnen.</li>' +
      '<li><span class="mem-i-kbd">App installieren</span> oder <span class="mem-i-kbd">Zum Startbildschirm hinzufügen</span> wählen.</li><li>Bestätigen.</li></ol></section>';
    var secs = isAndroid ? android + ios : ios + android;

    dlg = el('<dialog id="mem-install-dialog" aria-labelledby="mem-i-title" aria-describedby="mem-i-slogan"><div class="mem-i-scroll">' +
      '<button type="button" class="mem-i-close" aria-label="Schließen">' + X + '</button>' +
      '<div class="mem-i-head"><img alt="" src="' + ICON + '"><div><h2 class="mem-i-title" id="mem-i-title">Memoria installieren</h2><p class="mem-i-slogan" id="mem-i-slogan">Your second brain</p></div></div>' +
      '<button type="button" class="mem-i-primary" hidden>Jetzt installieren</button>' + secs +
      '<div class="mem-i-note" role="note"><h3>Gut zu wissen</h3><ul>' +
      '<li>Deine Daten bleiben lokal auf diesem Gerät. Kein Konto, keine Synchronisierung zwischen Geräten.</li>' +
      '<li>Die installierte App kann einen eigenen Speicher haben, getrennt vom Browser. Bei Bedarf vorher sichern und dort wieder einspielen.</li>' +
      '<li>Sichere regelmäßig: <span class="mem-i-kbd">Profil</span> &rarr; <span class="mem-i-kbd">Daten sichern</span> (JSON-Datei).</li>' +
      '<li>KI-Funktionen brauchen eine Internetverbindung. Web-Benachrichtigungen gibt es derzeit nicht.</li></ul></div>' +
      '<div class="mem-i-foot"><button type="button" class="mem-i-ghost" data-act="later">Später</button><button type="button" class="mem-i-ghost" data-act="done">Verstanden</button></div>' +
      '</div></dialog>');
    promptBtn = dlg.querySelector('.mem-i-primary');
    promptBtn.addEventListener('click', function () {
      if (!deferred) return;
      var p = deferred; deferred = null; syncPrompt();
      p.prompt(); if (p.userChoice) p.userChoice.then(function (c) { if (c && c.outcome === 'accepted') { fab.hidden = true; close(); } });
    });
    dlg.querySelector('.mem-i-close').addEventListener('click', dismiss);
    dlg.querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', dismiss); });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); dismiss(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dismiss(); });
    dlg.addEventListener('keydown', trap);

    document.body.appendChild(fab); document.body.appendChild(dlg);
    syncPrompt();
  }

  function syncPrompt() { if (promptBtn) promptBtn.hidden = !deferred; }
  function focusables() { return Array.prototype.filter.call(dlg.querySelectorAll('button,[href],input,[tabindex]:not([tabindex="-1"])'), function (n) { return !n.hidden && !n.disabled; }); }
  function trap(e) {
    if (e.key === 'Escape') { e.preventDefault(); dismiss(); return; }
    if (e.key !== 'Tab') return;
    var f = focusables(); if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function open() {
    lastFocus = document.activeElement;
    if (typeof dlg.showModal === 'function') dlg.showModal(); else { dlg.setAttribute('open', ''); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('role', 'dialog'); }
    fab.setAttribute('aria-expanded', 'true');
    (deferred ? promptBtn : dlg.querySelector('.mem-i-close')).focus();
  }
  function close() {
    if (!dlg) return;
    if (typeof dlg.close === 'function' && dlg.open) dlg.close(); else dlg.removeAttribute('open');
    if (fab) fab.setAttribute('aria-expanded', 'false');
    var t = lastFocus && document.contains(lastFocus) ? lastFocus : fab;
    if (t && t.focus) t.focus();
  }
  function dismiss() { store(KEY, '1'); fab.classList.add('mem-i-mini'); close(); }

  if (window.matchMedia) {
    var mq = window.matchMedia('(display-mode: standalone)');
    var onMq = function () { if (fab) fab.hidden = mq.matches; };
    if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
  }
  window.memoriaInstallHelp = function () { if (dlg) open(); };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
