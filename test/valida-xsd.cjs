// Genera un file XML per ogni rilevazione e data contabile (2025-2026) in /tmp/statificio-xml
// e lo valida con xmllint contro schemi/message.xsd (che importa cube.xsd).
require("../js/motore.js"); require("../js/xml.js");
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const rd = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", f)));
const D = { fondo: rd("fondo.json"), iscritti: rd("iscritti.json"), pensionati: rd("pensionati.json"), serie: rd("serie_mensili.json"), contab: rd("contabilita.json"), portafoglio: rd("portafoglio.json"), reclami: rd("reclami.json"), anomalie: rd("anomalie.json") };
const M = StatMotore.creaMotore(D, { rettifiche: () => ({}) });
const OUT = "/tmp/statificio-xml"; fs.mkdirSync(OUT, { recursive: true });
const xsd = path.join(__dirname, "..", "schemi", "message.xsd");
let ok = 0, ko = 0;
for (const sv of Object.keys(StatMotore.SURVEY)) {
  const tav = StatMotore.CATALOGO.filter((t) => t.applicabile && t.survey === sv);
  for (const d of StatMotore.dateContabili(StatMotore.SURVEY[sv].per, [2025, 2026])) {
    const code = M.surveyCode(sv);
    const x = StatXml.costruisci({ survey: code, ente: D.fondo.ente_segnalante, data: d, risultati: tav.map((t) => M.calcola(t.id, d)), numdec: StatMotore.NUMDEC });
    const f = path.join(OUT, StatXml.nomeFile(D.fondo.ente_segnalante, code, d)); fs.writeFileSync(f, x.xml);
    try { execFileSync("xmllint", ["--noout", "--schema", xsd, f], { stdio: "pipe" }); ok++; }
    catch (e) { ko++; console.log("KO", f, String(e.stderr).slice(0, 400)); }
  }
}
console.log(`validi ${ok}, non validi ${ko}`);
