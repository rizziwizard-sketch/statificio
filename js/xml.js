/* StatificIO - costruzione del file XML di segnalazione (formato INFOSTAT).
 * Struttura: <message> con <header> (survey, partner, initialDate, timeProduction, type) e
 * <content> con <dataSegment id="OBSERVATION">; ogni voce è un <cube id="{SURVEY}_{VOCESOTVOCE}">
 * con un'osservazione <obs> per combinazione di variabili e le variabili come <dim name value/>.
 * Importi con virgola virtuale (2,90 -> 290), nessun separatore delle migliaia, zeri non segnalati.
 * Rilevazione senza dati: un cubo SV000000 con MISURA = 1. */
(function (root) {
"use strict";
const NS_CUBE = "http://www.bankitalia.it/bolina/common/vo/cube";
const NS_MSG = "http://www.bankitalia.it/bolina/common/vo/message";
const xesc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
const virt = (v, dec) => String(Math.round(v * 10 ** dec));

function nowStamp() { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; }

/** risultati: array dei risultati del motore (stessa survey e stessa data contabile). */
function costruisci({ survey, ente, data, risultati, numdec, tipo = "SUBSTITUTION" }) {
  const dc = data.replace(/-/g, "");
  const L = [];
  L.push('<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>');
  L.push(`<message xmlns="${NS_MSG}" xmlns:cube="${NS_CUBE}">`);
  L.push("  <header>");
  L.push(`    <survey>${xesc(survey)}</survey>`);
  L.push(`    <partner>${xesc(ente)}</partner>`);
  L.push(`    <initialDate>${data}</initialDate>`);
  L.push(`    <timeProduction>${nowStamp()}</timeProduction>`);
  L.push(`    <type>${tipo}</type>`);
  L.push("  </header>");
  L.push("  <content>");
  L.push('    <dataSegment id="OBSERVATION">');
  let nCubi = 0, nObs = 0;
  const dim = (n, v) => `<dim name="${n}" value="${xesc(v)}" />`;
  const base = (voce) => [dim("ENTE_SEGN", ente), dim("VOCESOTVOCE", voce), dim("DATA_CONTABILE", dc)];
  for (const r of risultati) {
    for (const c of r.cubi) {
      const lst = c.obs || c.righe;
      if (!lst.length) continue;
      nCubi++;
      L.push(`      <cube xmlns="${NS_CUBE}" id="${xesc(survey + "_" + c.voce)}" lastObsId="${lst.length - 1}">`);
      lst.forEach((o, i) => {
        const parts = base(c.voce);
        if (c.obs) {
          for (const [n, v] of Object.entries(o.dims)) parts.push(dim(n, v));
          parts.push(dim("MISURA", virt(o.v, c.dec)));
        } else {
          for (const [n, v] of Object.entries(o)) {
            if (n.startsWith("_") || v === "" || v == null) continue;
            parts.push(dim(n, numdec[n] !== undefined ? virt(v, numdec[n]) : v));
          }
        }
        nObs++;
        L.push(`        <obs id="${i}">${parts.join("")}</obs>`);
      });
      L.push("      </cube>");
    }
  }
  if (!nCubi) {
    L.push(`      <cube xmlns="${NS_CUBE}" id="${xesc(survey)}_SV000000" lastObsId="0">`);
    L.push(`        <obs id="0">${[...base("SV000000"), dim("MISURA", "1")].join("")}</obs>`);
    L.push("      </cube>");
    nCubi = 1; nObs = 1;
  }
  L.push("    </dataSegment>");
  L.push("  </content>");
  L.push("</message>");
  return { xml: L.join("\n") + "\n", cubi: nCubi, osservazioni: nObs, vuota: !risultati.some((r) => r.cubi.length) };
}
const nomeFile = (ente, survey, data) => `${ente}_${survey}_${data.replace(/-/g, "")}.xml`;
root.StatXml = { costruisci, nomeFile };
})(typeof window !== "undefined" ? window : globalThis);
