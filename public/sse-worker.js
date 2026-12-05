/* One live connection to the graphics server for all editor / settings tabs of a browser.
   Browsers allow only 6 open connections per server (HTTP/1.1); every tab with its own
   EventSource used one up for good, so with a few tabs open new pages hung while loading. */
'use strict';

const ports = new Set();
let es = null;
let letzter = null;   // last state, so a newly opened tab gets it at once
let ok = null;

function senden(nachricht) { for (const p of ports) p.postMessage(nachricht); }

function starten() {
  es = new EventSource('/api/events');
  es.addEventListener('zustand', (ev) => {
    letzter = JSON.parse(ev.data);
    ok = true;
    senden({ typ: 'zustand', zustand: letzter });
  });
  es.onerror = () => { ok = false; senden({ typ: 'fehler' }); };
}

self.onconnect = (e) => {
  const port = e.ports[0];
  ports.add(port);
  port.onmessage = (m) => {
    if (m.data && m.data.typ === 'tschuess') {
      ports.delete(port);
      if (!ports.size && es) { es.close(); es = null; letzter = null; ok = null; }
    }
  };
  port.start();
  if (!es) starten();
  else if (ok && letzter) port.postMessage({ typ: 'zustand', zustand: letzter });
  else if (ok === false) port.postMessage({ typ: 'fehler' });
};
