// Esegue tutte le tavole per tutte le date e stampa esiti e controlli non superati.
require("../js/motore.js"); require("../js/xml.js");
const fs = require("fs"), path = require("path");
const rd = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", f)));
const D = { fondo: rd("fondo.json"), iscritti: rd("iscritti.json"), pensionati: rd("pensionati.json"), serie: rd("serie_mensili.json"), contab: rd("contabilita.json"), portafoglio: rd("portafoglio.json"), reclami: rd("reclami.json"), anomalie: rd("anomalie.json") };
const R = {}; const M = StatMotore.creaMotore(D, { rettifiche: () => R });
let tot = 0, t0 = Date.now(); const prob = [];
for (const t of StatMotore.CATALOGO.filter((x) => x.applicabile)) for (const d of M.date(t.id, [2025, 2026])) {
  const r = M.calcola(t.id, d); tot++;
  for (const c of r.controlli) if (c.livello !== "ok") prob.push(`${t.id} ${d} ${c.livello}: ${c.testo}${c.fix ? " [fix " + c.fix.id + "]" : ""}`);
}
console.log("calcoli", tot, "ms", Date.now() - t0); console.log(prob.join("\n"));
const sv = { AM: ["I.1"], DA: ["I.26", "I.27", "I.28", "I.29"] };
for (const [s, tv] of Object.entries(sv)) { const d = s === "AM" ? "2025-01-31" : "2025-12-31"; const x = StatXml.costruisci({ survey: s + "2", ente: "E99999", data: d, risultati: tv.map((t) => M.calcola(t, d)), numdec: StatMotore.NUMDEC }); console.log(s, x.cubi, x.osservazioni, (x.xml.length / 1024).toFixed(0) + "KB"); if (s === "AM") console.log(x.xml.slice(0, 1500)); }
