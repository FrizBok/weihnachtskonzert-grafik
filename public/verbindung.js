/* Live state from the graphics server for editor, settings page and the editor's program monitor.
   All tabs share one connection through a SharedWorker (see sse-worker.js). Without SharedWorker,
   or if it does not answer, each page falls back to its own EventSource. */
(function (global) {
  'use strict';

  function direkt(beiZustand, beiFehler) {
    const es = new EventSource('/api/events');
    es.addEventListener('zustand', (ev) => beiZustand(JSON.parse(ev.data)));
    es.onerror = beiFehler;
  }

  /** beiZustand({ daten, live }) on every change; beiFehler() while the server is not reachable. */
  function verbinde(beiZustand, beiFehler) {
    if (typeof SharedWorker !== 'function') return direkt(beiZustand, beiFehler);
    let worker;
    try { worker = new SharedWorker('sse-worker.js', { name: 'wk-verbindung' }); }
    catch { return direkt(beiZustand, beiFehler); }
    let antwort = false;
    worker.port.onmessage = (e) => {
      antwort = true;
      if (e.data.typ === 'zustand') beiZustand(e.data.zustand);
      else if (e.data.typ === 'fehler') beiFehler();
    };
    worker.port.start();
    addEventListener('pagehide', () => worker.port.postMessage({ typ: 'tschuess' }));
    // safety net: a worker that never answers must not leave the page without data
    setTimeout(() => {
      if (antwort) return;
      worker.port.close();
      direkt(beiZustand, beiFehler);
    }, 4000);
  }

  global.WKVerbindung = { verbinde };
})(window);
