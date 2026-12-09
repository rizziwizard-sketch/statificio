/* StatificIO - costruzione del file XML di segnalazione (formato INFOSTAT).
 * Struttura allineata a message.xsd, cube.xsd ed esempio13.xml della COVIP: <message> nel namespace
 * "message" con <header> (survey, partner, initialDate, timeProduction "aaaa-mm-gg hh:mm:ss", type) e
 * <content><dataSegment id="OBSERVATION">; ogni osservazione è un proprio <cube id="{SURVEY}_{VOCESOTVOCE}"
 * lastObsId="0"> nel namespace "cube" con un solo <obs id="0"> e le variabili come <dim name value/>.
 * Importi con virgola virtuale (2,90 -> 290), nessun separatore delle migliaia, zeri non segnalati.
 * Rilevazione senza dati: un cubo SV000000 con MISURA = 1. */
(function (root) {
"use strict";
const NS_CUBE = "http://www.bankitalia.it/bolina/common/vo/cube";
const NS_MSG = "http://www.bankitalia.it/bolina/common/vo/message";
const xesc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
const virt = (v, dec) => String(Math.round(v * 10 ** dec));

function nowStamp() { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; }

/** risultati: array dei risultati del motore (stessa survey e stessa data contabile). */
function costruisci({ survey, ente, data, risultati, numdec, tipo = "SUBSTITUTION" }) {
  const dc = data.replace(/-/g, "");
  const L = [];
  L.push('<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>');
  L.push(`<message xmlns:ns2="${NS_CUBE}" xmlns="${NS_MSG}">`);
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
      for (const o of c.obs || c.righe) {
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
        nCubi++; nObs++;
        L.push(`      <cube xmlns="${NS_CUBE}" id="${xesc(survey + "_" + c.voce)}" lastObsId="0">`);
        L.push(`        <obs id="0">`);
        for (const x of parts) L.push(`          ${x}`);
        L.push("        </obs>");
        L.push("      </cube>");
      }
    }
  }
  if (!nCubi) {
    L.push(`      <cube xmlns="${NS_CUBE}" id="${xesc(survey)}_SV000000" lastObsId="0">`);
    L.push(`        <obs id="0">`);
    for (const x of [...base("SV000000"), dim("MISURA", "1")]) L.push(`          ${x}`);
    L.push("        </obs>");
    L.push("      </cube>");
    nCubi = 1; nObs = 1;
  }
  L.push("    </dataSegment>");
  L.push("  </content>");
  L.push("</message>");
  return { xml: L.join("\n") + "\n", cubi: nCubi, osservazioni: nObs, vuota: !risultati.some((r) => r.cubi.length) };
}
/** Validazione del file secondo message.xsd e cube.xsd (struttura, ordine degli elementi, tipi ed
 * enumerazioni) più i controlli di coerenza INFOSTAT. parse(text) deve restituire un Document DOM. */
function valida(text, parse, atteso = {}) {
  const errori = [], avvisi = [];
  const E = (m) => { if (errori.length < 50) errori.push(m); };
  let doc;
  try { doc = parse(text); } catch (e) { return { ok: false, errori: ["XML non ben formato: " + e.message], avvisi, cubi: 0, osservazioni: 0 }; }
  const pe = doc.getElementsByTagName("parsererror")[0];
  if (pe) return { ok: false, errori: ["XML non ben formato: " + pe.textContent.slice(0, 200)], avvisi, cubi: 0, osservazioni: 0 };
  const kids = (el) => [...el.childNodes].filter((n) => n.nodeType === 1);
  const is = (el, ns, name) => el && el.namespaceURI === ns && el.localName === name;
  const root = doc.documentElement;
  if (!is(root, NS_MSG, "message")) { E(`Elemento radice atteso {${NS_MSG}}message, trovato ${root.localName}`); return { ok: false, errori, avvisi, cubi: 0, osservazioni: 0 }; }
  const top = kids(root);
  if (top.length !== 2 || !is(top[0], NS_MSG, "header") || !is(top[1], NS_MSG, "content")) E("message deve contenere esattamente header e content, in quest'ordine");
  const header = top.find((x) => is(x, NS_MSG, "header"));
  const H = {};
  if (header) {
    const ord = ["survey", "partner", "initialDate", "timeProduction", "type"];
    const hk = kids(header);
    if (hk.length !== 5 || hk.some((x, i) => !is(x, NS_MSG, ord[i]))) E("header deve contenere survey, partner, initialDate, timeProduction, type in quest'ordine");
    for (const x of hk) H[x.localName] = x.textContent.trim();
    if (H.initialDate && !/^\d{4}-\d{2}-\d{2}$/.test(H.initialDate)) E(`initialDate non è una xs:date: ${H.initialDate}`);
    if (H.type && !["SUBSTITUTION", "INTEGRATION"].includes(H.type)) E(`type non ammesso: ${H.type}`);
    if (H.timeProduction && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(H.timeProduction) && !/^\d+$/.test(H.timeProduction)) avvisi.push(`timeProduction non nel formato aaaa-mm-gg hh:mm:ss: ${H.timeProduction}`);
    if (H.partner && !/^[A-Z0-9]{6}$/.test(H.partner)) E(`partner deve essere un codice di 6 caratteri: ${H.partner}`);
    if (atteso.survey && H.survey !== atteso.survey) E(`survey ${H.survey} diversa da quella attesa ${atteso.survey}`);
    if (atteso.data && H.initialDate !== atteso.data) E(`initialDate ${H.initialDate} diversa dalla data contabile ${atteso.data}`);
  }
  const content = top.find((x) => is(x, NS_MSG, "content"));
  let nC = 0, nO = 0;
  if (content) {
    const ck = kids(content); let fase = 0, nSeg = 0;
    for (const x of ck) {
      const f = is(x, NS_CUBE, "dim") ? 0 : is(x, NS_MSG, "dataSegment") ? 1 : is(x, NS_MSG, "confirmSegment") ? 2 : -1;
      if (f < 0) { E(`Elemento non ammesso in content: ${x.localName}`); continue; }
      if (f < fase) E("Ordine degli elementi di content non valido"); fase = f;
      if (f === 1) nSeg++;
    }
    if (nSeg > 3) E("Al massimo 3 dataSegment");
    for (const seg of ck.filter((x) => is(x, NS_MSG, "dataSegment"))) {
      const id = seg.getAttribute("id");
      if (id && !["OBSERVATION", "DELETE", "INSERT", "PARTIAL_KEY_DELETE"].includes(id)) E(`dataSegment id non ammesso: ${id}`);
      if (H.type === "SUBSTITUTION" && id !== "OBSERVATION") E("Con type SUBSTITUTION il dataSegment deve avere id OBSERVATION");
      const cubes = kids(seg);
      if (!cubes.length) E("dataSegment senza cubi");
      for (const cube of cubes) {
        if (!is(cube, NS_CUBE, "cube")) { E(`Elemento non ammesso in dataSegment: ${cube.localName} (namespace ${cube.namespaceURI})`); continue; }
        nC++;
        const cid = cube.getAttribute("id") || "";
        const ch = kids(cube); let vistoObs = false, nObsCube = 0;
        for (const x of ch) {
          if (is(x, NS_CUBE, "dim")) { if (vistoObs) E(`Cubo ${cid}: dim dopo obs`); continue; }
          if (!is(x, NS_CUBE, "obs")) { E(`Cubo ${cid}: elemento non ammesso ${x.localName}`); continue; }
          vistoObs = true; nObsCube++; nO++;
          const dims = kids(x);
          if (!dims.length) E(`Cubo ${cid}: obs senza dim`);
          const D = {};
          for (const d of dims) {
            if (!is(d, NS_CUBE, "dim")) { E(`Cubo ${cid}: elemento non ammesso in obs ${d.localName}`); continue; }
            if (!d.hasAttribute("name") || !d.hasAttribute("value")) { E(`Cubo ${cid}: dim senza name o value`); continue; }
            const n = d.getAttribute("name");
            if (n !== n.trim() || /\s/.test(n)) E(`Cubo ${cid}: nome di variabile con spazi "${n}"`);
            if (D[n] !== undefined) E(`Cubo ${cid}: variabile ${n} ripetuta`);
            D[n] = d.getAttribute("value");
          }
          // coerenza INFOSTAT
          if (cid !== cid.trim()) E(`Id di cubo con spazi: "${cid}"`);
          if (D.ENTE_SEGN !== H.partner) E(`Cubo ${cid}: ENTE_SEGN ${D.ENTE_SEGN} diverso da partner ${H.partner}`);
          if (!D.VOCESOTVOCE || cid.trim() !== `${H.survey}_${D.VOCESOTVOCE}`) E(`Cubo ${cid}: id diverso da survey_VOCESOTVOCE (${H.survey}_${D.VOCESOTVOCE})`);
          if (H.initialDate && D.DATA_CONTABILE !== H.initialDate.replace(/-/g, "")) E(`Cubo ${cid}: DATA_CONTABILE ${D.DATA_CONTABILE} diversa da initialDate`);
          if (D.MISURA !== undefined) { if (!/^-?\d+$/.test(D.MISURA)) E(`Cubo ${cid}: MISURA non intera (${D.MISURA})`); else if (D.MISURA === "0") E(`Cubo ${cid}: valore zero da non segnalare`); }
          if (/^C/.test(D.VOCESOTVOCE || "") && D.MISURA === undefined) E(`Cubo ${cid}: voce aggregata senza MISURA`);
        }
        if (!nObsCube) E(`Cubo ${cid}: nessuna obs`);
        const lo = cube.getAttribute("lastObsId");
        if (lo != null && lo !== String(nObsCube - 1)) avvisi.push(`Cubo ${cid}: lastObsId ${lo} non coerente con ${nObsCube} osservazioni`);
      }
    }
  }
  return { ok: !errori.length, errori, avvisi: avvisi.slice(0, 20), cubi: nC, osservazioni: nO, survey: H.survey, data: H.initialDate };
}
const nomeFile = (ente, survey, data) => `${ente}_${survey}_${data.replace(/-/g, "")}.xml`;
root.StatXml = { costruisci, nomeFile, valida, NS_MSG, NS_CUBE };
})(typeof window !== "undefined" ? window : globalThis);
