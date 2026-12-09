/* StatificIO - applicazione.
 * Dati del fondo: file JSON in data/ (sintetici). Calcolo: js/motore.js. XML: js/xml.js.
 * Persistenza (se disponibile): db dell'artifact per stati del workflow, elaborazioni, rettifiche,
 * eventi e indice dei file XML; assets per il contenuto dei file XML. Senza db l'app funziona
 * in memoria per la sola sessione. */
{
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pad = (n) => String(n).padStart(2, "0");
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nowIso = () => { const d = new Date(); return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const fmtDate = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "—");
const fmtDateTime = (iso) => (iso ? fmtDate(iso) + " " + String(iso).slice(11, 16) : "—");
const fmtNum = (v, dec = 0) => Number(v).toLocaleString("it-IT", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: "always" });
const fmtEur = (v) => fmtNum(v, 2) + " €";
const fmtSize = (b) => (!b ? "—" : b > 1048576 ? (b / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
const fmtDur = (ms) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1).replace(".", ",")} s`);
const tick = () => new Promise((r) => setTimeout(r, 0));
const keyOf = (tav, data) => tav.replace(/\./g, "_") + "__" + data;
const OGGI = localDate();

const RUOLI = { operatore: "Operatore", verificatore: "Verificatore", responsabile: "Responsabile" };
const STATI = {
  da: { t: "Da elaborare", c: "off" }, elaborata: { t: "Elaborata", c: "s-yel" }, respinta: { t: "Respinta", c: "ko" },
  in_verifica: { t: "In verifica", c: "s-amb" }, verificata: { t: "Verificata", c: "s-ora" }, validata: { t: "Validata", c: "s-gry" },
};
const ESITI = { ok: ["on", "Senza rilievi"], avviso: ["warn", "Avvisi"], errore: ["ko", "Errori"] };
const { CATALOGO, SURVEY, etichettaData, scadenza, NUMDEC, NON_DOVUTE_NOTE } = StatMotore;
const APPL = CATALOGO.filter((t) => t.applicabile);
const ANNI = [2025, 2026];

const S = {
  D: null, M: null, sizes: {}, anno: 2026, ruolo: "operatore",
  stati: new Map(), elab: [], xml: [], eventi: [], rett: {},
  db: null, assets: null, downloads: null, persist: false,
  detail: null, detailPage: {}, running: false, vista: "schede", mod: {}, edit: null,
  crStati: new Set(), pvPer: "", pvSel: null,
};

// ------------------------------------------------------------------ util UI
function toast(msg, err = false) {
  const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : "");
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), err ? 6500 : 3500);
}
function modal(html) {
  $("#modalBox").innerHTML = html;
  $("#modal").classList.remove("hidden");
  $$("[data-close]", $("#modalBox")).forEach((b) => b.addEventListener("click", closeModal));
}
function closeModal() { $("#modal").classList.add("hidden"); }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
const pill = (stato) => `<span class="pill ${STATI[stato].c}">${STATI[stato].t}</span>`;
const pillEsito = (e) => (e ? `<span class="pill ${ESITI[e][0]}">${ESITI[e][1]}</span>` : '<span class="muted">—</span>');

/** Chiede una nota in una finestra della pagina (alert/prompt non sono disponibili). */
function chiediNota({ titolo, testo, etichetta = "Nota", obbligatoria = false, conferma = "Conferma", classe = "primary", check = null, checkObbliga = false }) {
  return new Promise((resolve) => {
    modal(`<div class="box-head"><div><h2>${esc(titolo)}</h2>${testo ? `<p class="muted" style="margin:6px 0 0">${testo}</p>` : ""}</div><button class="btn small" data-close>Chiudi</button></div>
      <div class="field"><label for="mNota">${esc(etichetta)}${obbligatoria ? " (obbligatoria)" : ""}</label><textarea class="input" id="mNota" style="font-family:inherit;font-size:14px"></textarea></div>
      ${check ? `<label class="check"><input type="checkbox" id="mChk"> ${esc(check)}</label>` : ""}
      <div class="err" id="mErr"></div>
      <div class="actions-row" style="justify-content:flex-end"><button class="btn" data-close>Annulla</button><button class="btn ${classe}" id="mOk">${esc(conferma)}</button></div>`);
    let done = false;
    const fine = (v) => { if (!done) { done = true; resolve(v); } };
    $$("[data-close]", $("#modalBox")).forEach((b) => b.addEventListener("click", () => fine(null)));
    $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") fine(null); }, { once: true });
    $("#mOk").addEventListener("click", () => {
      const v = $("#mNota").value.trim();
      const ck = check ? $("#mChk").checked : false;
      if ((obbligatoria || (checkObbliga && ck)) && !v) { $("#mErr").textContent = "Scrivi una nota per proseguire"; return; }
      closeModal(); fine(check ? { nota: v, check: ck } : v);
    });
    setTimeout(() => $("#mNota").focus(), 30);
  });
}

async function saveFile(filename, blob) {
  if (S.downloads) {
    try { await S.downloads.save({ filename, data: blob }); return true; }
    catch (e) { if (e && e.code === "declined") return false; toast("Impossibile salvare il file: " + (e && e.message ? e.message : e), true); return false; }
  }
  try {
    const u = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: u, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    return true;
  } catch { toast("Il download non è disponibile in questa vista", true); return false; }
}
async function sha256(text) { try { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join(""); } catch { return ""; } }

// ------------------------------------------------------------------ navigazione
function showTab(tab) {
  $$(".nav button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  $$("main > section").forEach((s) => s.classList.toggle("hidden", s.id !== "sec-" + tab));
  try { localStorage.setItem("statificio.tab", tab); } catch {}
  renderTab(tab);
}
const tabCorrente = () => ($(".nav button[aria-selected=true]") || {}).dataset?.tab || "control";
$$(".nav button").forEach((b) => b.addEventListener("click", () => { if (b.dataset.tab === "tavole") chiudiDettaglio(); showTab(b.dataset.tab); }));
$("#sideToggle").addEventListener("click", () => $("#app").classList.toggle("collapsed"));
function renderTab(tab = tabCorrente()) {
  if (!S.M) return;
  ({ control: renderControl, dati: renderDati, prova: renderProva, tavole: () => (S.detail ? renderDettaglio() : renderTavole()), xml: renderXml, storage: renderStorage })[tab]?.();
  renderCounts();
}
let renderTimer = null;
const renderSoon = () => { clearTimeout(renderTimer); renderTimer = setTimeout(() => { if (!S.edit) renderTab(); }, 60); }; // durante una modifica manuale non si ridisegna, per non perdere i valori digitati

// anno
function renderAnni() {
  $$("[data-anno]").forEach((el) => {
    el.innerHTML = ANNI.map((a) => `<button data-v="${a}" aria-pressed="${a === S.anno}">${a}</button>`).join("");
    $$("button", el).forEach((b) => b.addEventListener("click", () => { S.anno = +b.dataset.v; try { localStorage.setItem("statificio.anno", S.anno); } catch {} renderAnni(); if (S.detail) chiudiDettaglio(); renderTab(); }));
  });
}
// ruolo
function renderRuolo() { $$("#roleSeg button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === S.ruolo))); }
$$("#roleSeg button").forEach((b) => b.addEventListener("click", () => { S.ruolo = b.dataset.v; try { localStorage.setItem("statificio.ruolo", S.ruolo); } catch {} renderRuolo(); renderTab(); toast("Ora operi come " + RUOLI[S.ruolo]); }));

// ------------------------------------------------------------------ stato e persistenza
const statoDi = (tav, data) => S.stati.get(keyOf(tav, data)) || null;
const codStato = (tav, data) => (statoDi(tav, data) || { stato: "da" }).stato;
const items = (anno = S.anno, filtro = () => true) => APPL.filter(filtro).flatMap((t) => S.M.date(t.id, [anno]).map((d) => ({ t, d })));
const surveyOf = (t) => S.M.surveyCode(t.survey);

async function salvaStato(key, rec) {
  S.stati.set(key, rec);
  if (S.db) await S.db.doc("stati/" + key).set(rec);
}
async function logEvento(testo, extra = {}) {
  const ev = { ts: nowIso(), ruolo: S.ruolo, testo, ...extra };
  if (S.db) { try { await S.db.collection("eventi").doc().set(ev); } catch (e) { console.warn(e); } }
  else { S.eventi.unshift(ev); S.eventi = S.eventi.slice(0, 80); }
}
const storia = (rec, azione, nota = "") => [...((rec && rec.storia) || []), { ts: nowIso(), ruolo: S.ruolo, azione, nota }].slice(-25);

async function connectStore() {
  const use = window.claude && typeof window.claude.use === "function" ? window.claude.use.bind(window.claude) : null;
  if (!use) { storeFallback(); return; }
  use("downloads").then((d) => { S.downloads = d; }).catch(() => {});
  use("assets").then((a) => { S.assets = a; renderStoreMsg(); }).catch(() => {});
  let db = null;
  try { db = await use("db"); } catch { db = null; }
  if (!db) { storeFallback(); return; }
  S.db = db; S.persist = true;
  renderStoreMsg();
  const timer = setTimeout(() => { $("#storeMsg").innerHTML = '<div class="banner">L\'archivio non risponde ancora: gli stati mostrati potrebbero non essere aggiornati.</div>'; }, 10000);
  db.collection("stati").onSnapshot((snap) => {
    if (!snap.metadata.fromCache) { clearTimeout(timer); renderStoreMsg(); }
    S.stati = new Map(snap.docs.map((d) => [d.id, d.data()]));
    renderSoon();
  }, (e) => { clearTimeout(timer); console.warn(e); $("#storeMsg").innerHTML = '<div class="banner">Archivio non disponibile in questa vista: le modifiche valgono solo per la sessione.</div>'; S.db = null; });
  db.collection("elaborazioni").orderBy("creato_il", "desc").limit(100).onSnapshot((snap) => { S.elab = snap.docs.map((d) => ({ id: d.id, ...d.data() })); renderSoon(); }, () => {});
  db.collection("xml").orderBy("creato_il", "desc").limit(300).onSnapshot((snap) => { S.xml = snap.docs.map((d) => ({ id: d.id, ...d.data() })); renderSoon(); }, () => {});
  db.collection("eventi").orderBy("ts", "desc").limit(60).onSnapshot((snap) => { S.eventi = snap.docs.map((d) => d.data()); renderSoon(); }, () => {});
  db.collection("modifiche").onSnapshot((snap) => { S.mod = Object.fromEntries(snap.docs.map((d) => { const x = d.data(); return [x.tav + "|" + x.data, x.valori || []]; })); S.modDocs = Object.fromEntries(snap.docs.map((d) => [d.data().tav + "|" + d.data().data, d.data()])); S.M && S.M.svuotaCache(); if (!S.edit) renderSoon(); }, () => {});
  db.collection("rettifiche").onSnapshot((snap) => { S.rett = Object.fromEntries(snap.docs.map((d) => [d.data().id, d.data()])); S.M && S.M.svuotaCache(); renderSoon(); }, () => {});
}
function storeFallback() { S.db = null; S.persist = false; renderStoreMsg(); }
function renderStoreMsg() {
  const m = $("#storeMsg");
  if (!S.db) m.innerHTML = '<div class="banner info">In questa vista stati, elaborazioni e file XML non vengono salvati: restano disponibili solo finché la pagina è aperta.</div>';
  else m.innerHTML = "";
}

// ------------------------------------------------------------------ CONTROL ROOM
function riepilogo(lista) {
  const c = { da: 0, elaborata: 0, respinta: 0, in_verifica: 0, verificata: 0, validata: 0, errori: 0, avvisi: 0 };
  for (const { t, d } of lista) { const r = statoDi(t.id, d); c[r ? r.stato : "da"]++; if (r && r.stato !== "validata") { if (r.esito === "errore") c.errori++; if (r.esito === "avviso") c.avvisi++; } }
  return c;
}
const barra = (c, tot) => `<div class="stack-bar" title="${["validata", "verificata", "in_verifica", "elaborata", "respinta", "da"].map((k) => `${STATI[k].t}: ${c[k]}`).join(" · ")}">${["validata", "verificata", "in_verifica", "elaborata", "respinta", "da"].map((k) => (c[k] ? `<i class="st-${k}" style="width:${(c[k] / tot) * 100}%"></i>` : "")).join("")}</div>`;
const xmlDi = (survey, data) => S.xml.filter((x) => x.survey === survey && x.data === data && !x.bozza);
function adempimenti(anno = S.anno) {
  const out = [];
  for (const sv of Object.keys(SURVEY)) {
    const tav = APPL.filter((t) => t.survey === sv);
    if (!tav.length) continue;
    for (const d of StatMotore.dateContabili(SURVEY[sv].per, [anno])) out.push({ sv, code: S.M.surveyCode(sv), d, tav, scad: scadenza(sv, d) });
  }
  return out;
}

function renderControl() {
  const lst = items();
  const c = riepilogo(lst);
  const ad = adempimenti();
  const xmlOk = ad.filter((a) => xmlDi(a.code, a.d).length).length;
  const ritardo = ad.filter((a) => a.scad < OGGI && !xmlDi(a.code, a.d).length);
  const prossime = ad.filter((a) => a.scad >= OGGI && !xmlDi(a.code, a.d).length).sort((a, b) => a.scad.localeCompare(b.scad));
  const pr = prossime[0];
  const pct = lst.length ? Math.round((c.validata / lst.length) * 100) : 0;
  $("#crTiles").innerHTML = `
    <div class="tile"><span class="lab">Tavole da produrre</span><span class="big num">${fmtNum(lst.length)}</span><span class="sub">${APPL.length} tavole × periodi dell'anno ${S.anno}</span></div>
    <div class="tile ok"><span class="lab">Validate</span><span class="big num">${pct}%</span><span class="sub">${fmtNum(c.validata)} su ${fmtNum(lst.length)}</span><div class="mini-bar ${pct === 100 ? "done" : ""}"><i style="width:${pct}%"></i></div></div>
    <div class="tile"><span class="lab">In lavorazione</span><span class="big num">${fmtNum(c.elaborata + c.respinta + c.in_verifica + c.verificata)}</span><span class="sub">${c.in_verifica} in verifica · ${c.verificata} da autorizzare</span></div>
    <div class="tile ${c.errori ? "ko" : c.avvisi ? "warn" : ""}"><span class="lab">Anomalie aperte</span><span class="big num">${c.errori + c.avvisi}</span><span class="sub">${c.errori} errori · ${c.avvisi} avvisi</span></div>
    <div class="tile"><span class="lab">File XML</span><span class="big num">${xmlOk}<span style="font-size:16px;color:var(--muted)"> / ${ad.length}</span></span><span class="sub">adempimenti con file prodotto</span></div>
    <div class="tile ${ritardo.length ? "ko" : ""}"><span class="lab">Prossima scadenza</span><span class="big num" style="font-size:22px">${pr ? fmtDate(pr.scad) : "—"}</span><span class="sub">${pr ? `${pr.code} · ${etichettaData(SURVEY[pr.sv].per, pr.d)}` : "Nessun invio in sospeso"}${ritardo.length ? ` · <b style="color:var(--accent)">${ritardo.length} in ritardo</b>` : ""}</span></div>`;
  // per rilevazione
  $("#crSurvey").innerHTML = Object.keys(SURVEY).map((sv) => {
    const tav = APPL.filter((t) => t.survey === sv); if (!tav.length) return "";
    const l = items(S.anno, (t) => t.survey === sv); const cc = riepilogo(l);
    const a = ad.filter((x) => x.sv === sv);
    const nx = a.filter((x) => !xmlDi(x.code, x.d).length).sort((p, q) => p.scad.localeCompare(q.scad))[0];
    const late = nx && nx.scad < OGGI;
    return `<tr><td><span class="sv-tag">${esc(S.M.surveyCode(sv))}</span> ${esc(SURVEY[sv].nome)}</td><td>${{ M: "Mensile", T: "Trimestrale", A: "Annuale" }[SURVEY[sv].per]}</td>
      <td class="r num">${tav.length}</td><td class="r num">${a.length}</td><td>${barra(cc, l.length)}</td>
      <td class="r num">${cc.validata}/${l.length}</td><td class="r num">${a.filter((x) => xmlDi(x.code, x.d).length).length}/${a.length}</td>
      <td>${nx ? `<span class="${late ? "pill ko" : "num"}">${fmtDate(nx.scad)}</span> <span class="muted" style="font-size:12px">${esc(etichettaData(SURVEY[sv].per, nx.d))}</span>` : '<span class="pill on">Completata</span>'}</td></tr>`;
  }).join("");
  // matrice con filtri
  renderCrFiltri(lst);
  const fSv = $("#crSv").value, fEs = $("#crEsito").value;
  const passa = (t, d, r, late) => {
    const st = r ? r.stato : "da";
    if (S.crStati.size && !S.crStati.has(st)) return false;
    if (fEs === "anomalie" && !(r && r.stato !== "validata" && r.esito !== "ok")) return false;
    if ((fEs === "errore" || fEs === "avviso") && !(r && r.stato !== "validata" && r.esito === fEs)) return false;
    if (fEs === "ritardo" && !late) return false;
    return true;
  };
  const MESI = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
  let h = `<div class="hd" style="text-align:left;padding-left:6px">Tavola</div>` + MESI.map((m) => `<div class="hd">${m}</div>`).join("");
  let grp = "", nVis = 0;
  const filtrato = S.crStati.size || fEs;
  for (const t of APPL) {
    if (fSv && t.survey !== fSv) continue;
    const span = { M: 1, T: 3, A: 12 }[t.per];
    const celle = S.M.date(t.id, [S.anno]).map((d) => { const r = statoDi(t.id, d); const late = scadenza(t.survey, d) < OGGI && !xmlDi(surveyOf(t), d).length; return { d, r, late, ok: passa(t, d, r, late) }; });
    if (filtrato && !celle.some((c) => c.ok)) continue;
    if (t.gruppo + t.survey !== grp) { grp = t.gruppo + t.survey; h += `<div class="grp">${esc(S.M.surveyCode(t.survey))} · ${esc(SURVEY[t.survey].nome)}</div>`; }
    h += `<div class="rl" title="${esc(t.titolo)}"><b>${esc(t.codice)}</b><span>${esc(t.titolo)}</span></div>`;
    for (const { d, r, late, ok } of celle) {
      const st = r ? r.stato : "da"; if (ok) nVis++;
      const mark = r && r.stato !== "validata" && r.esito === "errore" ? "!" : r && r.stato !== "validata" && r.esito === "avviso" ? "△" : st === "validata" ? "✓" : "";
      h += `<button class="cell st-${st}${late ? " late" : ""}${ok ? "" : " dim"}" style="grid-column:span ${span}" data-open="${esc(t.id)}|${d}" title="${esc(t.codice + " · " + etichettaData(t.per, d) + " · " + STATI[st].t + (r && r.esito !== "ok" ? " · " + ESITI[r.esito][1] : "") + (late ? " · scadenza superata" : ""))}">${span >= 3 ? `<span class="x">${esc(etichettaData(t.per, d))}</span>&nbsp;` : ""}${mark}</button>`;
    }
  }
  $("#crMatrix").innerHTML = filtrato && !nVis ? '<p class="muted" style="grid-column:1/-1;margin:8px 6px">Nessuna tavola corrisponde ai filtri.</p>' : h;
  $$("#crMatrix [data-open]").forEach((b) => b.addEventListener("click", () => { const [t, d] = b.dataset.open.split("|"); apriDettaglio(t, d); }));
  // anomalie
  const anom = lst.map(({ t, d }) => ({ t, d, r: statoDi(t.id, d) })).filter((x) => x.r && x.r.stato !== "validata" && x.r.esito !== "ok");
  $("#crAnomCount").textContent = anom.length; $("#crAnomCount").className = "pill " + (anom.some((x) => x.r.esito === "errore") ? "ko" : anom.length ? "warn" : "on");
  $("#crAnom").innerHTML = anom.length ? `<div class="tbl-wrap"><table><thead><tr><th>Tavola</th><th>Periodo</th><th>Controlli</th><th>Stato</th><th></th></tr></thead><tbody>${anom.map((x) => `<tr><td><b>${esc(x.t.codice)}</b> <span class="muted">${esc(x.t.titolo)}</span></td><td>${esc(etichettaData(x.t.per, x.d))}</td><td>${pillEsito(x.r.esito)} <span class="muted" style="font-size:12px">${x.r.n_err || 0} err · ${x.r.n_avv || 0} avv</span></td><td>${pill(x.r.stato)}</td><td class="actions"><button class="btn small" data-open="${esc(x.t.id)}|${x.d}">Apri</button></td></tr>`).join("")}</tbody></table></div>`
    : `<p class="muted" style="margin:0">Nessuna anomalia aperta sulle tavole elaborate del ${S.anno}.</p>`;
  $$("#crAnom [data-open]").forEach((b) => b.addEventListener("click", () => { const [t, d] = b.dataset.open.split("|"); apriDettaglio(t, d); }));
  // log
  $("#crLog").innerHTML = S.eventi.length ? S.eventi.slice(0, 14).map((e) => `<div class="ev"><span class="t">${esc(fmtDateTime(e.ts))}</span><span><b>${esc(RUOLI[e.ruolo] || e.ruolo)}</b> · ${esc(e.testo)}</span></div>`).join("") : '<p class="muted" style="margin:0">Le attività di elaborazione, verifica, validazione e produzione dei file compariranno qui.</p>';
}

function renderCrFiltri(lst) {
  const sel = $("#crSv");
  if (sel.options.length <= 1) sel.innerHTML += Object.keys(SURVEY).filter((sv) => APPL.some((t) => t.survey === sv)).map((sv) => `<option value="${sv}">${S.M.surveyCode(sv)} · ${SURVEY[sv].nome}</option>`).join("");
  const fSv = sel.value;
  const c = riepilogo(lst.filter(({ t }) => !fSv || t.survey === fSv));
  $("#crChips").innerHTML = ["da", "elaborata", "in_verifica", "verificata", "validata", "respinta"].map((k) => `<button class="chip" data-st="${k}" aria-pressed="${S.crStati.has(k)}"><i class="st-${k}"></i>${STATI[k].t}<b>${c[k]}</b></button>`).join("");
  $$("#crChips .chip").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.st; S.crStati.has(k) ? S.crStati.delete(k) : S.crStati.add(k); renderControl(); }));
}
$("#crSv").addEventListener("change", () => renderControl());
$("#crEsito").addEventListener("change", () => renderControl());
$("#crReset").addEventListener("click", () => { S.crStati.clear(); $("#crSv").value = ""; $("#crEsito").value = ""; renderControl(); });

// ------------------------------------------------------------------ DATI DEL FONDO
const FILES = [
  ["fondo.json", "Struttura del fondo: anagrafica, comparti, mandati, spese, rendite", "Titolo II (II.1–II.9)", (D) => 1 + D.fondo.comparti.length + D.fondo.mandati.length, "Statica"],
  ["iscritti.json", "Anagrafica e posizioni degli iscritti: adesione, comparto, contributi annui, eventi, uscite", "I.1, I.2, I.26–I.28", (D) => D.iscritti.length, "2025–2026"],
  ["pensionati.json", "Pensionati con rendita erogata tramite convenzione", "I.2, I.29", (D) => D.pensionati.length, "2025–2026"],
  ["serie_mensili.json", "Patrimonio, valore quota, contributi e flussi mensili per comparto", "I.1, I.2, I.4", (D) => D.serie.length, "gen 2025 – dic 2026"],
  ["contabilita.json", "Stato patrimoniale trimestrale per comparto, conto economico e oneri annuali", "I.3, I.9, I.11", (D) => Object.keys(D.contab.trimestri).length * 3 + 2, "8 trimestri, 2 esercizi"],
  ["portafoglio.json", "Anagrafica titoli e posizioni del depositario per mandato, derivati", "I.5, I.6, I.14–I.18", (D) => D.portafoglio.posizioni.length + D.portafoglio.posizioni_derivati.length, "8 trimestri"],
  ["reclami.json", "Registro dei reclami", "I.7", (D) => D.reclami.length, "2025–2026"],
];
function renderDati() {
  const D = S.D, y = S.anno, fine = `${y}-12-31`;
  const serie = D.serie.find((s) => s.fine === fine);
  const patr = D.fondo.comparti.reduce((t, c) => t + serie.comparti[c.id].patrimonio, 0);
  const att = D.iscritti.filter((s) => S.M.attivo(s, fine)).length;
  const nuovi = D.iscritti.filter((s) => s.adesione.startsWith(String(y))).length;
  const contr = D.serie.filter((s) => s.mese.startsWith(String(y))).reduce((t, s) => t + D.fondo.comparti.reduce((u, c) => u + s.comparti[c.id].contributi, 0), 0);
  $("#dtTiles").innerHTML = `
    <div class="tile"><span class="lab">Fondo</span><span style="font-family:var(--font-display);font-weight:800;font-size:17px">${esc(D.fondo.denominazione)}</span><span class="sub">Albo n. ${esc(D.fondo.albo)} · ${esc(D.fondo.tipologia_desc)} · ente ${esc(D.fondo.ente_segnalante)}</span></div>
    <div class="tile"><span class="lab">Iscritti al 31/12/${y}</span><span class="big num">${fmtNum(att)}</span><span class="sub">${fmtNum(nuovi)} nuove adesioni nell'anno</span></div>
    <div class="tile"><span class="lab">Patrimonio al 31/12/${y}</span><span class="big num">${fmtNum(patr / 1e6, 1)} mln €</span><span class="sub">${D.fondo.comparti.length} comparti · ${D.fondo.mandati.length} mandati</span></div>
    <div class="tile"><span class="lab">Contributi ${y}</span><span class="big num">${fmtNum(contr / 1e6, 2)} mln €</span><span class="sub">aderente, datore di lavoro e TFR</span></div>
    <div class="tile"><span class="lab">Titoli in portafoglio</span><span class="big num">${fmtNum(D.portafoglio.titoli.length)}</span><span class="sub">${D.portafoglio.derivati.length} strumenti derivati</span></div>`;
  $("#dtFiles").innerHTML = FILES.map(([f, desc, tav, n, cov]) => `<tr><td class="mono"><b>${f}</b></td><td>${esc(desc)}</td><td class="r num">${fmtNum(n(D))}</td><td>${esc(cov)}</td><td><span class="tag">${esc(tav)}</span></td><td class="r num">${fmtSize(S.sizes[f])}</td>
    <td class="actions"><button class="btn small" data-prev="${f}">Anteprima</button><button class="btn small" data-csv="${f}">CSV</button></td></tr>`).join("");
  $$("#dtFiles [data-prev]").forEach((b) => b.addEventListener("click", () => anteprimaFile(b.dataset.prev)));
  $$("#dtFiles [data-csv]").forEach((b) => b.addEventListener("click", () => { const r = righeFile(b.dataset.csv); saveFile(b.dataset.csv.replace(".json", ".csv"), new Blob(["﻿" + toCsv(r)], { type: "text/csv" })); }));
  $("#dtComp").innerHTML = D.fondo.comparti.map((c) => `<tr><td class="mono">${c.cod}</td><td><b>${esc(c.nome)}</b> <span class="muted">${esc(c.categoria)}</span></td><td>${esc(c.orizzonte)}</td><td class="r num">${fmtEur(serie.comparti[c.id].patrimonio)}</td><td class="r num">${fmtNum(serie.comparti[c.id].quota, 3)}</td></tr>`).join("");
  $("#dtMand").innerHTML = D.fondo.mandati.map((m) => `<tr><td class="mono">${m.cod}</td><td>${esc(m.gestore)}</td><td>${esc(D.fondo.comparti.find((c) => c.id === m.comparto).nome)}</td><td>${esc(m.tipo)}</td><td class="r num">${fmtNum(m.comm_gest, 2)}%</td></tr>`).join("");
}
function righeFile(f) {
  const D = S.D;
  const flat = (o, p = "") => Object.entries(o).reduce((a, [k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? Object.assign(a, flat(v, p + k + ".")) : ((a[p + k] = Array.isArray(v) ? (v.length && typeof v[0] === "object" ? `${v.length} elementi` : v.join("; ")) : v), a)), {});
  if (f === "fondo.json") return [flat({ ...D.fondo, comparti: undefined, mandati: undefined }), ...D.fondo.comparti.map((c) => flat({ tipo: "comparto", ...c, benchmark: c.benchmark.map((b) => b[0]) })), ...D.fondo.mandati.map((m) => flat({ tipo: "mandato", ...m }))];
  if (f === "iscritti.json") return D.iscritti.map((s) => ({ id: s.id, sesso: s.sesso, nascita: s.nascita, provincia: s.prov, cond_prof: s.cond, tipo_adesione: s.tipo_ade, adesione: s.adesione, comparto: s.comparti[s.comparti.length - 1].comparto, posizione_2024: s.pos0, ...Object.fromEntries(ANNI.flatMap((y) => [[`contrib_${y}`, s.anni[y] ? Math.round((s.anni[y].ca + s.anni[y].cd + s.anni[y].tfr) * 100) / 100 : 0], [`posizione_${y}`, s.anni[y] ? s.anni[y].pos ?? "" : ""]])), eventi: s.eventi.map((e) => `${e.tipo} ${e.data}`).join("; "), uscita: s.uscita ? `${s.uscita.causale} ${s.uscita.data}` : "" }));
  if (f === "pensionati.json") return D.pensionati.map((p) => ({ ...p }));
  if (f === "serie_mensili.json") return D.serie.flatMap((s) => Object.entries(s.comparti).map(([c, v]) => ({ mese: s.mese, comparto: c, ...v })));
  if (f === "contabilita.json") return [...Object.entries(D.contab.trimestri).flatMap(([q, cs]) => Object.entries(cs).map(([c, v]) => flat({ data: q, comparto: c, ...v }))), ...Object.entries(D.contab.annuale).flatMap(([y, a]) => Object.entries(a.comparti).map(([c, v]) => flat({ esercizio: y, comparto: c, ...v })))];
  if (f === "portafoglio.json") { const T = new Map(D.portafoglio.titoli.map((t) => [t.cod, t])); return D.portafoglio.posizioni.map((p) => ({ ...p, descrizione: T.get(p.cod).descrizione, tipo: T.get(p.cod).tipo, valuta: T.get(p.cod).valuta })); }
  if (f === "reclami.json") return D.reclami.map((r) => ({ ...r, area: r.area ?? "" }));
  return [];
}
function toCsv(rows) {
  if (!rows.length) return "";
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v) => { const s = v == null ? "" : typeof v === "number" ? String(v).replace(".", ",") : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(";"), ...rows.map((r) => cols.map((c) => cell(r[c])).join(";"))].join("\n");
}
function anteprimaFile(f) {
  const rows = righeFile(f); const cols = [...new Set(rows.slice(0, 200).flatMap((r) => Object.keys(r)))].slice(0, 14);
  modal(`<div class="box-head"><div><div class="eyebrow">Anteprima</div><h2 class="mono">${esc(f)}</h2><p class="muted" style="margin:6px 0 0">${fmtNum(rows.length)} righe · prime 100 mostrate${cols.length === 14 ? " · prime 14 colonne" : ""}</p></div><button class="btn small" data-close>Chiudi</button></div>
    <div class="tbl-wrap"><table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 100).map((r) => `<tr>${cols.map((c) => `<td class="${typeof r[c] === "number" ? "r num" : ""}">${esc(typeof r[c] === "number" ? fmtNum(r[c], Number.isInteger(r[c]) ? 0 : 2) : r[c])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
}

// ------------------------------------------------------------------ PRODUZIONE DI PROVA
// Tavole dovute: per un mese le mensili; a fine trimestre anche le trimestrali; a dicembre anche le annuali.
function pvEleggibili() {
  const per = $("#pvPeriodo").value.slice(2) || null;
  return APPL.filter((t) => (!S.pvPer || t.per === S.pvPer) && (!per || S.M.date(t.id, [S.anno]).includes(per)));
}
function pvItems() {
  const per = $("#pvPeriodo").value.slice(2) || null;
  return pvEleggibili().filter((t) => S.pvSel.has(t.id)).flatMap((t) => S.M.date(t.id, [S.anno]).filter((d) => !per || d === per).map((d) => ({ t, d })));
}
function renderProva() {
  if (!S.pvSel) S.pvSel = new Set(APPL.map((t) => t.id));
  const sel = $("#pvPeriodo"); const prev = sel.value;
  const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  sel.innerHTML = `<option value="">Tutto l'anno ${S.anno}</option>` + StatMotore.dateContabili("M", [S.anno]).map((d, i) => `<option value="P:${d}">${MESI[i]} ${S.anno} · fine periodo ${fmtDate(d)}${(i + 1) % 3 === 0 ? (i === 11 ? " · mensili, trimestrali e annuali" : " · mensili e trimestrali") : " · mensili"}</option>`).join("");
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
  $$("#pvPer button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === S.pvPer)));
  const per = sel.value.slice(2) || null;
  $("#pvRegola").textContent = per
    ? `Al ${fmtDate(per)} sono dovute ${+per.slice(5, 7) === 12 ? "le tavole mensili, trimestrali e annuali" : +per.slice(5, 7) % 3 === 0 ? "le tavole mensili e trimestrali" : "solo le tavole mensili"}${S.pvPer ? ", filtrate per periodicità" : ""}.`
    : `Tutte le date contabili del ${S.anno}: 12 fine mese per le mensili, 4 fine trimestre per le trimestrali, il 31/12 per le annuali${S.pvPer ? ", filtrate per periodicità" : ""}.`;
  const el = pvEleggibili();
  let h = "";
  for (const sv of Object.keys(SURVEY)) {
    const tv = el.filter((t) => t.survey === sv); if (!tv.length) continue;
    h += `<div class="pv-grp"><div class="gh"><input type="checkbox" data-grp="${sv}" ${tv.every((t) => S.pvSel.has(t.id)) ? "checked" : ""} aria-label="Seleziona tutte le tavole ${S.M.surveyCode(sv)}"><span class="sv-tag">${S.M.surveyCode(sv)}</span>${esc(SURVEY[sv].nome)}</div>
      ${tv.map((t) => { const ds = S.M.date(t.id, [S.anno]).filter((d) => !per || d === per); const c = riepilogo(ds.map((d) => ({ t, d }))); return `<label class="${S.pvSel.has(t.id) ? "" : "off"}"><input type="checkbox" data-tav="${esc(t.id)}" ${S.pvSel.has(t.id) ? "checked" : ""}><b class="mono">${esc(t.codice)}</b><span>${esc(t.titolo)}</span><span class="muted" style="font-size:12px">${ds.length} ${ds.length === 1 ? "periodo" : "periodi"}</span><span>${c.validata === ds.length ? pill("validata") : c.da === ds.length ? pill("da") : `<span class="muted" style="font-size:12px">${c.validata}/${ds.length} validate</span>`}</span></label>`; }).join("")}</div>`;
  }
  $("#pvList").innerHTML = h || '<p class="muted" style="margin:6px">Nessuna tavola dovuta con questa combinazione di periodo e periodicità.</p>';
  $$("#pvList [data-tav]").forEach((i) => i.addEventListener("change", () => { i.checked ? S.pvSel.add(i.dataset.tav) : S.pvSel.delete(i.dataset.tav); renderProva(); }));
  $$("#pvList [data-grp]").forEach((i) => i.addEventListener("change", () => { for (const t of el.filter((x) => x.survey === i.dataset.grp)) i.checked ? S.pvSel.add(t.id) : S.pvSel.delete(t.id); renderProva(); }));
  const nSel = el.filter((t) => S.pvSel.has(t.id)).length;
  $("#pvSelInfo").textContent = `· ${nSel} di ${el.length} selezionate`;
  pvCount();
  const hist = S.elab;
  $("#pvHist").innerHTML = hist.length ? hist.slice(0, 40).map((e) => `<tr><td>${fmtDateTime(e.creato_il)}</td><td>${e.anno}</td><td>${(e.survey || []).map((s) => `<span class="sv-tag">${esc(s)}</span>`).join(" ")}</td><td>${e.data ? fmtDate(e.data) : "Tutte"}</td><td class="r num">${e.tavole}</td><td class="r num">${e.ok}</td><td class="r num">${e.avvisi}</td><td class="r num">${e.errori}</td><td>${esc(RUOLI[e.ruolo] || "")}</td><td class="r num">${fmtDur(e.durata_ms || 0)}</td></tr>`).join("")
    : `<tr><td colspan="10" class="muted">Nessuna elaborazione ancora: scegli periodo e tavole e avviala.</td></tr>`;
}
$("#pvPeriodo").addEventListener("change", () => renderProva());
$$("#pvPer button").forEach((b) => b.addEventListener("click", () => { S.pvPer = b.dataset.v; renderProva(); }));
$("#pvAll").addEventListener("click", () => { for (const t of pvEleggibili()) S.pvSel.add(t.id); renderProva(); });
$("#pvNone").addEventListener("click", () => { for (const t of pvEleggibili()) S.pvSel.delete(t.id); renderProva(); });
function pvCount() { const n = pvItems().length; $("#pvCount").textContent = `${n} tavole × periodo`; $("#pvGo").disabled = !n || S.running || S.ruolo !== "operatore"; $("#pvGo").title = S.ruolo !== "operatore" ? "Richiede il ruolo Operatore" : ""; }

$("#pvGo").addEventListener("click", async () => {
  if (S.running) return;
  const lst = pvItems(); if (!lst.length) return;
  const rival = $("#pvRival").checked;
  S.running = true; $("#pvGo").disabled = true;
  $("#pvRun").classList.remove("hidden"); $("#pvEsito").innerHTML = "";
  const t0 = Date.now(); const id = "EL" + Date.now().toString(36).toUpperCase();
  const cnt = { ok: 0, avviso: 0, errore: 0, saltate: 0, invariate: 0 };
  const righe = []; const writes = [];
  try {
    for (let i = 0; i < lst.length; i++) {
      const { t, d } = lst[i];
      $("#pvRunTxt").textContent = `Tav. ${t.codice} · ${etichettaData(t.per, d)}`;
      $("#pvRunPct").textContent = `${i + 1} / ${lst.length}`;
      $("#pvBar > i").style.width = `${((i + 1) / lst.length) * 100}%`;
      if (i % 3 === 0) await tick();
      const key = keyOf(t.id, d); const prev = S.stati.get(key);
      const avanzato = prev && ["in_verifica", "verificata", "validata"].includes(prev.stato);
      if (avanzato && !rival) { cnt.saltate++; righe.push({ t, d, stato: prev.stato, esito: prev.esito, nota: "Già in lavorazione: non rielaborata" }); continue; }
      const r = S.M.calcola(t.id, d);
      cnt[r.esito]++;
      const nErr = r.controlli.filter((c) => c.livello === "errore").length, nAvv = r.controlli.filter((c) => c.livello === "avviso").length;
      if (avanzato && prev.impronta === r.impronta) { cnt.invariate++; righe.push({ t, d, stato: prev.stato, esito: r.esito, oss: r.osservazioni, nota: "Dati invariati: stato mantenuto" }); continue; }
      const rec = { tav: t.id, data: d, survey: r.survey, stato: "elaborata", esito: r.esito, n_err: nErr, n_avv: nAvv, osservazioni: r.osservazioni, impronta: r.impronta, elaborazione: id, aggiornato_il: nowIso(), ruolo: S.ruolo, storia: storia(prev, prev ? "Rielaborata" : "Elaborata", `${r.osservazioni} osservazioni · ${ESITI[r.esito][1].toLowerCase()}${avanzato ? ` · era ${STATI[prev.stato].t.toLowerCase()}` : ""}`) };
      S.stati.set(key, rec);
      if (S.db) writes.push(S.db.doc("stati/" + key).set(rec));
      if (writes.length >= 12) { await Promise.all(writes.splice(0)); }
      righe.push({ t, d, stato: "elaborata", esito: r.esito, oss: r.osservazioni, nota: "" });
    }
    await Promise.all(writes);
    const durata = Date.now() - t0;
    const per = $("#pvPeriodo").value;
    const el = { creato_il: nowIso(), anno: S.anno, survey: [...new Set(lst.map((x) => surveyOf(x.t)))], data: per ? per.slice(2) : null, tavole: lst.length, ok: cnt.ok, avvisi: cnt.avviso, errori: cnt.errore, saltate: cnt.saltate, ruolo: S.ruolo, durata_ms: durata };
    if (S.db) await S.db.collection("elaborazioni").doc(id).set(el); else S.elab.unshift({ id, ...el });
    await logEvento(`Elaborazione di prova ${S.anno}: ${lst.length - cnt.saltate} tavole elaborate (${cnt.errore} con errori, ${cnt.avviso} con avvisi)${cnt.saltate ? `, ${cnt.saltate} già in lavorazione lasciate invariate` : ""}`);
    $("#pvBar").classList.add("done");
    $("#pvRunTxt").textContent = `Elaborazione completata in ${fmtDur(durata)}`;
    $("#pvEsito").innerHTML = `<div class="banner ${cnt.errore ? "err" : cnt.avviso ? "" : "ok"}">${lst.length - cnt.saltate} tavole elaborate: ${cnt.ok} senza rilievi, ${cnt.avviso} con avvisi, ${cnt.errore} con errori${cnt.saltate ? `; ${cnt.saltate} già in verifica o validate non sono state toccate` : ""}.</div>
      <div class="tbl-wrap" style="max-height:46vh"><table><thead><tr><th>Tavola</th><th>Periodo</th><th class="r">Osservazioni</th><th>Controlli</th><th>Stato</th><th>Note</th><th></th></tr></thead><tbody>
      ${righe.map((x) => `<tr><td><b>${esc(x.t.codice)}</b> <span class="muted">${esc(x.t.titolo)}</span></td><td>${esc(etichettaData(x.t.per, x.d))}</td><td class="r num">${x.oss != null ? fmtNum(x.oss) : "—"}</td><td>${pillEsito(x.esito)}</td><td>${pill(x.stato)}</td><td class="muted">${esc(x.nota)}</td><td class="actions"><button class="btn small" data-open="${esc(x.t.id)}|${x.d}">Apri</button></td></tr>`).join("")}</tbody></table></div>`;
    $$("#pvEsito [data-open]").forEach((b) => b.addEventListener("click", () => { const [t, d] = b.dataset.open.split("|"); apriDettaglio(t, d); }));
    toast("Elaborazione completata");
  } catch (e) {
    console.error(e); toast("Elaborazione interrotta: " + (e.message || e), true);
  } finally { S.running = false; setTimeout(() => $("#pvBar").classList.remove("done"), 1500); renderCounts(); renderProva(); }
});

// ------------------------------------------------------------------ TAVOLE: elenco
function filtroTavole() {
  const sv = $("#fSurvey").value, st = $("#fStato").value, es = $("#fEsito").value, q = $("#fCerca").value.trim().toLowerCase();
  return items(S.anno, (t) => !sv || t.survey === sv).filter(({ t, d }) => {
    const r = statoDi(t.id, d);
    if (st && (r ? r.stato : "da") !== st) return false;
    if (es && (!r || r.esito !== es)) return false;
    if (q && !(t.codice + " " + t.titolo).toLowerCase().includes(q)) return false;
    return true;
  });
}
function renderTavole() {
  const fs = $("#fSurvey");
  if (fs.options.length <= 1) fs.innerHTML += Object.keys(SURVEY).filter((sv) => APPL.some((t) => t.survey === sv)).map((sv) => `<option value="${sv}">${S.M.surveyCode(sv)} · ${SURVEY[sv].nome}</option>`).join("");
  const lst = filtroTavole();
  $("#tvInfo").textContent = `${fmtNum(lst.length)} tavole per periodo`;
  $("#tvRows").innerHTML = lst.map(({ t, d }) => {
    const r = statoDi(t.id, d);
    return `<tr><td><b>${esc(t.codice)}</b></td><td>${esc(t.titolo)}</td><td><span class="sv-tag">${esc(surveyOf(t))}</span></td><td>${esc(etichettaData(t.per, d))}</td>
      <td class="r num">${r ? fmtNum(r.osservazioni) : "—"}</td><td>${pillEsito(r && r.esito)}</td><td>${pill(r ? r.stato : "da")}</td><td class="muted" style="font-size:12.5px">${r ? fmtDateTime(r.aggiornato_il) : "—"}</td>
      <td class="actions">${(() => { const a = r && prossimaAzione(r); return a && a.verso && a.ruolo === S.ruolo ? `<button class="btn small brand" data-act="${esc(t.id)}|${d}">${esc(a.label)}</button>` : ""; })()}<button class="btn small" data-open="${esc(t.id)}|${d}">Apri</button></td></tr>`;
  }).join("") || `<tr><td colspan="9" class="muted">Nessuna tavola corrisponde ai filtri.</td></tr>`;
  $$("#tvRows [data-act]").forEach((b) => b.addEventListener("click", () => { const [tv, d] = b.dataset.act.split("|"); const a = prossimaAzione(statoDi(tv, d)); transizione(tv, d, a.verso, a.azione, a.opts); }));
  $$("#tvRows [data-open]").forEach((b) => b.addEventListener("click", () => { const [t, d] = b.dataset.open.split("|"); apriDettaglio(t, d); }));
  $("#tvNonDovute").innerHTML = "Non dovute per un fondo negoziale: " + CATALOGO.filter((t) => !t.applicabile).map((t) => `Tav. ${esc(t.codice)} ${esc(t.titolo)} (${esc(t.motivo.toLowerCase())})`).join("; ") + ". " + esc(NON_DOVUTE_NOTE);
  const can = (r) => ({ op: S.ruolo === "operatore", ver: S.ruolo === "verificatore", resp: S.ruolo === "responsabile" })[r];
  $("#tvBulkSend").disabled = !can("op"); $("#tvBulkSend").title = can("op") ? "" : "Richiede il ruolo Operatore";
  $("#tvBulkVer").disabled = !can("ver"); $("#tvBulkVer").title = can("ver") ? "" : "Richiede il ruolo Verificatore";
  $("#tvBulkVal").disabled = !can("resp"); $("#tvBulkVal").title = can("resp") ? "" : "Richiede il ruolo Responsabile";
}
["#fSurvey", "#fStato", "#fEsito"].forEach((s) => $(s).addEventListener("change", renderTavole));
$("#fCerca").addEventListener("input", renderTavole);

async function bulk(daStato, versoStato, condizione, azione, etichetta, opzione = null) {
  const base = filtroTavole().map(({ t, d }) => ({ t, d, r: statoDi(t.id, d) })).filter((x) => x.r && daStato.includes(x.r.stato));
  let lst = base.filter(condizione);
  if (!lst.length && !(opzione && base.length)) { toast("Nessuna tavola, tra quelle filtrate, è pronta per questa azione"); return; }
  const extra = opzione ? base.filter((x) => !condizione(x) && opzione.cond(x)).length : 0;
  const res = await chiediNota({ titolo: `${etichetta}: ${lst.length} tavole`, testo: `L'azione vale per le tavole visibili con i filtri correnti.${extra ? ` Altre ${extra} tavole hanno avvisi.` : ""}`, etichetta: "Nota", conferma: etichetta, check: extra ? opzione.label.replace("{n}", extra) : null, checkObbliga: true });
  if (res === null) return;
  const nota = typeof res === "string" ? res : res.nota;
  if (res && res.check) lst = base.filter((x) => condizione(x) || opzione.cond(x));
  if (!lst.length) { toast("Nessuna tavola selezionata"); return; }
  const writes = []; let fatte = 0; const saltate = [];
  for (const x of lst) {
    const cur = S.M.calcola(x.t.id, x.d);
    const cambiato = cur.impronta !== x.r.impronta;
    if (cambiato && versoStato === "validata") { saltate.push(`${x.t.codice} ${etichettaData(x.t.per, x.d)} (dati cambiati dopo la verifica)`); continue; }
    if (cambiato && cur.esito === "errore") { saltate.push(`${x.t.codice} ${etichettaData(x.t.per, x.d)} (errori bloccanti)`); continue; }
    fatte++;
    const rec = { ...x.r, ...(cambiato ? datiCorrenti(cur) : {}), stato: versoStato, aggiornato_il: nowIso(), ruolo: S.ruolo, storia: storia(x.r, azione, cambiato ? `${nota ? nota + " · " : ""}dati aggiornati (impronta ${x.r.impronta} → ${cur.impronta})` : nota) };
    if (versoStato === "verificata") rec.nota_verifica = nota;
    S.stati.set(keyOf(x.t.id, x.d), rec);
    if (S.db) writes.push(S.db.doc("stati/" + keyOf(x.t.id, x.d)).set(rec));
    if (writes.length >= 12) await Promise.all(writes.splice(0));
  }
  await Promise.all(writes);
  if (fatte) await logEvento(`${azione}: ${fatte} tavole del ${S.anno}`);
  if (saltate.length) modal(`<div class="box-head"><h2>${fatte} tavole aggiornate, ${saltate.length} non aggiornate</h2><button class="btn small" data-close>Chiudi</button></div><p style="margin:0">Queste tavole sono rimaste nello stato precedente:</p><div class="tbl-wrap"><table><tbody>${saltate.map((x) => `<tr><td>${esc(x)}</td></tr>`).join("")}</tbody></table></div>`);
  else toast(`${fatte} tavole aggiornate`);
  renderTab();
}
$("#tvBulkSend").addEventListener("click", () => bulk(["elaborata", "respinta"], "in_verifica", (x) => x.r.esito !== "errore", "Inviata in verifica", "Invia in verifica"));
$("#tvBulkVer").addEventListener("click", () => bulk(["in_verifica"], "verificata", (x) => x.r.esito === "ok", "Verifica approvata", "Approva la verifica", { cond: (x) => x.r.esito === "avviso", label: "Approva anche le {n} tavole con avvisi (la nota diventa la motivazione)" }));
$("#tvBulkVal").addEventListener("click", () => bulk(["verificata"], "validata", () => true, "Validazione autorizzata", "Autorizza la validazione"));

/** Dati aggiornati di una tavola da registrare nello stato (dopo un ricalcolo). */
const datiCorrenti = (r) => ({ esito: r.esito, n_err: r.controlli.filter((c) => c.livello === "errore").length, n_avv: r.controlli.filter((c) => c.livello === "avviso").length, osservazioni: r.osservazioni, impronta: r.impronta });

/** Prossima transizione del workflow per una tavola, con il ruolo che la può eseguire. */
function prossimaAzione(r) {
  if (!r) return { verso: null, ruolo: "operatore", label: "Elabora" };
  if ((r.stato === "elaborata" || r.stato === "respinta") && r.esito !== "errore") return { verso: "in_verifica", ruolo: "operatore", label: "Invia in verifica", azione: "Inviata in verifica", opts: { titolo: "Invia in verifica", etichetta: "Nota per il Verificatore (facoltativa)" } };
  if (r.stato === "in_verifica") return { verso: "verificata", ruolo: "verificatore", label: "Approva la verifica", azione: "Verifica approvata", opts: { titolo: "Approva la verifica", testo: r.esito === "avviso" ? `La tavola ha ${r.n_avv || ""} avvisi: motiva perché li accetti.` : "", etichetta: "Esito della verifica", obbligatoria: r.esito === "avviso", classe: "brand" } };
  if (r.stato === "verificata") return { verso: "validata", ruolo: "responsabile", label: "Autorizza la validazione", azione: "Validazione autorizzata", opts: { titolo: "Autorizza la validazione", testo: "Dopo la validazione la tavola entra nel file XML della rilevazione.", etichetta: "Nota (facoltativa)", conferma: "Autorizza" } };
  return null;
}

// ------------------------------------------------------------------ TAVOLE: dettaglio
function apriDettaglio(tav, data) {
  S.detail = { tav, data }; S.detailPage = {}; S.edit = null;
  if (tabCorrente() !== "tavole") showTab("tavole"); else renderDettaglio();
  window.scrollTo(0, 0);
}
function chiudiDettaglio() { S.detail = null; S.edit = null; $("#tvDetail").classList.add("hidden"); $("#tvList").classList.remove("hidden"); }

function renderDettaglio() {
  const { tav, data } = S.detail;
  const t = CATALOGO.find((x) => x.id === tav);
  const r = S.M.calcola(tav, data);
  const rec = statoDi(tav, data);
  const st = rec ? rec.stato : "da";
  const cambiato = rec && rec.impronta !== r.impronta;
  $("#tvList").classList.add("hidden");
  const box = $("#tvDetail"); box.classList.remove("hidden");
  const dates = S.M.date(tav, ANNI); const i = dates.indexOf(data);
  const steps = [["elaborata", "Elaborata"], ["in_verifica", "In verifica"], ["verificata", "Verificata"], ["validata", "Validata"]];
  const ord = { da: -1, elaborata: 0, respinta: 0, in_verifica: 1, verificata: 2, validata: 3 }[st];
  const stepHtml = steps.map(([k, l], j) => `<div class="step ${j < ord || (j === ord && k === "validata") ? "done" : j === ord ? (st === "respinta" ? "ko" : "cur") : ""}"><span class="n">${j < ord || st === "validata" ? "✓" : j + 1}</span>${j === 0 && st === "respinta" ? "Respinta" : l}</div>`).join("");
  const nErr = r.controlli.filter((c) => c.livello === "errore").length, nAvv = r.controlli.filter((c) => c.livello === "avviso").length;
  const ruolo = S.ruolo;
  const A = [];
  const motivi = [];
  const btn = (id, label, cls, ok, why) => { if (!ok && why && !why.startsWith("Richiede il ruolo")) motivi.push(`${label}: ${why}`); return `<button class="btn ${cls}" id="${id}" ${ok ? "" : "disabled"} title="${esc(ok ? "" : why)}">${label}</button>`; };
  if (st === "da" || st === "elaborata" || st === "respinta") A.push(btn("acElab", st === "da" ? "Elabora" : "Rielabora", "", ruolo === "operatore", "Richiede il ruolo Operatore"));
  if (st === "elaborata" || st === "respinta") A.push(btn("acSend", "Invia in verifica", "brand", ruolo === "operatore" && nErr === 0, ruolo !== "operatore" ? "Richiede il ruolo Operatore" : "ci sono errori bloccanti da correggere (rettifica o modifica manuale)"));
  if (st === "in_verifica") { A.push(btn("acRej", "Respingi", "", ruolo === "verificatore", "Richiede il ruolo Verificatore")); A.push(btn("acVer", "Approva la verifica", "brand", ruolo === "verificatore" && nErr === 0, ruolo !== "verificatore" ? "Richiede il ruolo Verificatore" : "con i dati attuali la tavola ha errori bloccanti: respingila")); }
  if (st === "verificata") { A.push(btn("acRej", "Respingi", "", ruolo === "responsabile" || ruolo === "verificatore", "Richiede il ruolo Verificatore o Responsabile")); if (cambiato) A.push(btn("acBack", "Rimanda in verifica", "brand", ruolo === "responsabile" || ruolo === "verificatore", "Richiede il ruolo Verificatore o Responsabile")); A.push(btn("acVal", "Autorizza la validazione", "primary", ruolo === "responsabile" && !cambiato, ruolo !== "responsabile" ? "Richiede il ruolo Responsabile" : "i dati sono cambiati dopo la verifica: rimandala in verifica")); }
  if (st === "validata") A.push(btn("acRev", "Revoca la validazione", "", ruolo === "responsabile", "Richiede il ruolo Responsabile"));
  A.push(`<button class="btn" id="acCsv">Esporta CSV</button>`);
  const late = scadenza(t.survey, data) < OGGI && !xmlDi(surveyOf(t), data).length;
  box.innerHTML = `
    <div class="page-head">
      <div><div class="actions-row" style="gap:8px"><button class="btn small" id="dtBack">← Tutte le tavole</button><span class="sv-tag">${esc(r.survey)}</span><span class="muted">${esc(t.gruppo)}</span></div>
        <h1 style="margin-top:10px">Tav. ${esc(t.codice)} · ${esc(t.titolo)}</h1>
        <p>Data contabile ${fmtDate(data)} (${esc(etichettaData(t.per, data))}) · scadenza di invio ${fmtDate(scadenza(t.survey, data))}${late ? ' <span class="pill ko">Scaduta</span>' : ""} · ${fmtNum(r.osservazioni)} osservazioni · impronta <span class="mono">${r.impronta}</span></p></div>
      <div class="actions-row"><button class="btn small" id="dtPrev" ${i > 0 ? "" : "disabled"}>← ${i > 0 ? esc(etichettaData(t.per, dates[i - 1])) : ""}</button><button class="btn small" id="dtNext" ${i < dates.length - 1 ? "" : "disabled"}>${i < dates.length - 1 ? esc(etichettaData(t.per, dates[i + 1])) : ""} →</button></div>
    </div>
    <div class="card">
      <div class="card-head"><div class="steps">${stepHtml}</div><div>${pill(st)}</div></div>
      ${cambiato ? `<div class="banner">I dati sono cambiati dall'ultimo passaggio (impronta ${esc(rec.impronta)} → ${esc(r.impronta)}). ${st === "in_verifica" ? "Approvando la verifica registri i valori attuali, che vedi qui sotto." : st === "verificata" ? "Per autorizzare la validazione la tavola deve prima tornare in verifica." : st === "validata" ? "La tavola validata non segue più i dati: revoca la validazione per aggiornarla." : "Rielabora o invia in verifica: verranno registrati i valori attuali."}</div>` : ""}
      ${st === "da" ? '<div class="banner info">La tavola non è ancora stata elaborata: i dati qui sotto sono un\'anteprima calcolata dai file del fondo.</div>' : ""}
      <div class="actions-row">${A.join("")}</div>
      ${motivi.length ? `<p class="muted" style="margin:0;font-size:12.5px">${motivi.map(esc).join(" · ")}</p>` : ""}
      ${(() => { const a = prossimaAzione(rec); if (!a || !a.verso || a.ruolo === S.ruolo || cambiato) return ""; return `<div class="hint">Prossimo passo: <b>${esc(a.label)}</b>, di competenza del ${esc(RUOLI[a.ruolo])}.<button class="btn small" id="acRole" data-r="${a.ruolo}">Passa al ruolo ${esc(RUOLI[a.ruolo])}</button></div>`; })()}
      ${r.modifiche ? `<div class="banner">${r.modifiche} valori modificati a mano: le celle evidenziate in arancione mostrano il valore calcolato al passaggio del mouse.</div>` : ""}
    </div>
    <div class="split ${S.vista === "schema" ? "wide" : ""}" id="dtSplit">
      <div style="display:grid;gap:22px;min-width:0;align-content:start">
        <div class="actions-row"><span class="lab muted" style="font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase">Consultazione</span>
          <div class="seg" id="vistaSeg"><button data-v="schede" aria-pressed="${S.vista !== "schema"}">Schede</button><button data-v="schema" aria-pressed="${S.vista === "schema"}">Formato Covip</button></div></div>
        <div style="display:grid;gap:22px;min-width:0" id="dtDati"></div></div>
      <div style="display:grid;gap:22px">
        <div class="card"><div class="card-head"><h2>Controlli</h2>${pillEsito(r.esito)}</div>
          <div>${r.controlli.map((c, k) => `<div class="chk ${c.livello}"><span class="ic">${c.livello === "ok" ? "✓" : c.livello === "avviso" ? "!" : "×"}</span><span>${esc(c.testo)}</span><span>${c.fix ? `<button class="btn small" data-fix="${k}" ${S.ruolo === "operatore" && st !== "validata" ? "" : "disabled"} title="${S.ruolo === "operatore" ? "" : "Richiede il ruolo Operatore"}">Rettifica</button>` : ""}</span></div>`).join("")}</div>
          <p class="muted" style="margin:0;font-size:12.5px">${nErr ? "Gli errori bloccano l'invio in verifica." : nAvv ? "Gli avvisi non bloccano, ma il Verificatore deve motivarne l'accettazione." : "Nessun rilievo."}</p></div>
        <div class="card"><div class="card-head"><h2>Storia</h2></div>
          <div class="timeline">${rec && rec.storia && rec.storia.length ? [...rec.storia].reverse().map((e) => `<div class="ev"><span class="t">${esc(fmtDateTime(e.ts))}</span><span><b>${esc(e.azione)}</b> · ${esc(RUOLI[e.ruolo] || e.ruolo)}${e.nota ? `<div class="muted">${esc(e.nota)}</div>` : ""}</span></div>`).join("") : '<p class="muted" style="margin:0">Nessuna attività registrata.</p>'}</div></div>
      </div>
    </div>`;
  $("#dtBack").addEventListener("click", () => { chiudiDettaglio(); renderTavole(); });
  $("#dtPrev").addEventListener("click", () => apriDettaglio(tav, dates[i - 1]));
  $("#dtNext").addEventListener("click", () => apriDettaglio(tav, dates[i + 1]));
  $$("[data-fix]", box).forEach((b) => b.addEventListener("click", () => applicaRettifica(r.controlli[+b.dataset.fix].fix, tav, data)));
  const on = (id, fn) => { const el = $("#" + id); if (el) el.addEventListener("click", fn); };
  on("acElab", () => elaboraSingola(tav, data));
  on("acSend", () => transizione(tav, data, "in_verifica", "Inviata in verifica", { titolo: "Invia in verifica", etichetta: "Nota per il Verificatore (facoltativa)" }));
  on("acVer", () => transizione(tav, data, "verificata", "Verifica approvata", { titolo: "Approva la verifica", testo: nAvv ? `La tavola ha ${nAvv} avvisi: motiva perché li accetti.` : "", etichetta: "Esito della verifica", obbligatoria: nAvv > 0, classe: "brand" }));
  on("acBack", () => transizione(tav, data, "in_verifica", "Rimandata in verifica", { titolo: "Rimanda in verifica", testo: "La tavola torna al Verificatore con i dati attuali.", etichetta: "Motivo", obbligatoria: true, conferma: "Rimanda in verifica" }));
  on("acRej", () => transizione(tav, data, "respinta", "Respinta", { titolo: "Respingi la tavola", etichetta: "Motivo", obbligatoria: true, conferma: "Respingi" }));
  on("acVal", () => transizione(tav, data, "validata", "Validazione autorizzata", { titolo: "Autorizza la validazione", testo: "Dopo la validazione la tavola entra nel file XML della rilevazione.", etichetta: "Nota (facoltativa)", conferma: "Autorizza" }));
  on("acRev", () => transizione(tav, data, "elaborata", "Validazione revocata", { titolo: "Revoca la validazione", etichetta: "Motivo", obbligatoria: true, conferma: "Revoca" }));
  on("acRole", () => { S.ruolo = $("#acRole").dataset.r; try { localStorage.setItem("statificio.ruolo", S.ruolo); } catch {} renderRuolo(); renderDettaglio(); toast("Ora operi come " + RUOLI[S.ruolo]); });
  on("acCsv", () => saveFile(`${r.survey}_Tav_${t.codice}_${data.replace(/-/g, "")}.csv`, new Blob(["﻿" + csvTavola(r)], { type: "text/csv" })));
  $$("#vistaSeg button", box).forEach((b) => b.addEventListener("click", () => { S.vista = b.dataset.v; try { localStorage.setItem("statificio.vista", S.vista); } catch {} $$("#vistaSeg button", box).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); S.detailPage = {}; $("#dtSplit").classList.toggle("wide", S.vista === "schema"); renderDatiTavola(r, t); }));
  renderDatiTavola(r, t);
}
function csvTavola(r) {
  const rows = [];
  for (const c of r.cubi) {
    if (c.obs) for (const o of c.obs) rows.push({ VOCESOTVOCE: c.voce, DESCRIZIONE: c.desc, ...o.dims, VALORE: Math.round(o.v * 10 ** c.dec) / 10 ** c.dec, MISURA: Math.round(o.v * 10 ** c.dec) });
    else for (const o of c.righe) rows.push({ VOCESOTVOCE: c.voce, DESCRIZIONE: c.desc, ...Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith("_"))) });
  }
  return toCsv(rows);
}
function renderDatiTavola(r, t) {
  const el = $("#dtDati");
  if (S.vista === "schema") { renderSchema(r, t); return; }
  if (!r.cubi.length) { el.innerHTML = `<div class="card"><h2>Dati</h2><div class="empty" style="height:auto;padding:30px"><div>Nessun dato da segnalare per questo periodo.</div></div></div>`; return; }
  const DL = StatMotore.DIMLAB;
  const rec = statoDi(r.tav, r.data);
  const puo = S.ruolo === "operatore" && (!rec || rec.stato !== "validata");
  const perche = S.ruolo !== "operatore" ? "Richiede il ruolo Operatore" : "Tavola validata: revoca la validazione per modificarla";
  const inEdit = (ci) => S.edit && S.edit.tav === r.tav && S.edit.data === r.data && S.edit.ci === ci;
  const bottoni = (c, ci) => inEdit(ci)
    ? `<div class="actions-row">${c.obs ? (c.obs.some((o) => o._mod) ? `<button class="btn small" data-reset="${ci}">Ripristina i valori calcolati</button>` : "") : (c.righe.some((o) => o._mod) ? `<button class="btn small" data-reset="${ci}">Ripristina i valori calcolati</button>` : "")}<button class="btn small" data-cancel="${ci}">Annulla</button><button class="btn small primary" data-save="${ci}">Salva modifiche</button></div>`
    : `<button class="btn small" data-edit="${ci}" ${puo && !S.edit ? "" : "disabled"} title="${esc(puo ? (S.edit ? "Termina prima la modifica in corso" : "Modifica i valori a mano") : perche)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>Modifica</button>`;
  el.innerHTML = r.cubi.map((c, ci) => {
    const ed = inEdit(ci);
    if (c.obs) {
      const dims = [...new Set(c.obs.flatMap((o) => Object.keys(o.dims)))];
      const tot = c.obs.reduce((t, o) => t + o.v, 0);
      return `<div class="card ${ed ? "editing" : ""}"><div class="card-head"><div class="voce-head"><code>${esc(c.voce)}</code><h3 style="font-size:15px">${esc(c.desc)}</h3><span class="muted" style="font-size:12.5px">${c.unita} · ${c.dec} decimali virtuali</span></div>${bottoni(c, ci)}</div>
        <div class="tbl-wrap"><table><thead><tr>${dims.map((d) => `<th>${esc(DL[d] || d)}</th>`).join("")}<th class="r">Valore</th><th class="r">MISURA</th></tr></thead><tbody>
        ${c.obs.map((o, oi) => `<tr>${dims.map((d) => `<td>${esc(S.M.decodifica(d, o.dims[d]))}</td>`).join("")}<td class="r num ${o._mod ? "mod" : ""}" ${o._mod ? `title="Valore calcolato: ${esc(fmtNum(o._orig, c.dec))}"` : ""}>${ed ? `<input class="ed" data-o="${oi}" value="${esc(fmtNum(o.v, c.dec))}" inputmode="decimal" aria-label="Valore">` : `<b>${fmtNum(o.v, c.dec)}</b>`}</td><td class="r num mono muted">${Math.round(o.v * 10 ** c.dec)}</td></tr>`).join("")}
        ${c.obs.length > 1 && c.unita !== "%" && !c.voce.startsWith("C00007") && !c.voce.startsWith("C00123") ? `<tr><td colspan="${dims.length}" class="muted">Totale</td><td class="r num"><b>${fmtNum(tot, c.dec)}</b></td><td></td></tr>` : ""}</tbody></table></div>
        ${ed ? '<p class="muted" style="margin:0;font-size:12.5px">Scrivi i valori in formato italiano (1.234,56). Al salvataggio ti verrà chiesta una nota; la tavola torna in stato Elaborata e i controlli vengono rieseguiti.</p>' : ""}</div>`;
    }
    const cols = [...new Set(c.righe.slice(0, 50).flatMap((o) => Object.keys(o)))].filter((k) => !k.startsWith("_"));
    return `<div class="card ${ed ? "editing" : ""}" data-ci="${ci}"><div class="card-head"><div class="voce-head"><code>${esc(c.voce)}</code><h3 style="font-size:15px">${esc(c.desc)}</h3><span class="muted" style="font-size:12.5px">${fmtNum(c.righe.length)} righe</span></div>
      <div class="actions-row">${c.righe.length > 25 ? `<input class="input" data-q="${ci}" placeholder="Cerca nelle righe…" style="max-width:220px" value="${esc((S.detailPage[ci] || {}).q || "")}">` : ""}${cols.some((k) => StatMotore.NUMDEC[k] !== undefined) ? bottoni(c, ci) : ""}</div></div>
      <div class="tbl-wrap" style="max-height:52vh"><table><thead><tr>${cols.map((k) => `<th class="${StatMotore.NUMDEC[k] !== undefined ? "r" : ""}">${esc(DL[k] || k)}</th>`).join("")}</tr></thead><tbody data-body="${ci}"></tbody></table></div>
      <div class="pager" data-pager="${ci}"></div>
      ${ed ? '<p class="muted" style="margin:0;font-size:12.5px">Si modificano i campi numerici della pagina visibile; cambia pagina solo dopo aver salvato. Al salvataggio ti verrà chiesta una nota.</p>' : ""}</div>`;
  }).join("");
  r.cubi.forEach((c, ci) => { if (c.righe) drawRighe(c, ci, inEdit(ci)); });
  $$("[data-q]", el).forEach((inp) => inp.addEventListener("input", () => { S.detailPage[inp.dataset.q] = { p: 0, q: inp.value.trim().toLowerCase() }; drawRighe(r.cubi[+inp.dataset.q], +inp.dataset.q, inEdit(+inp.dataset.q)); }));
  $$("[data-edit]", el).forEach((b) => b.addEventListener("click", () => { S.edit = { tav: r.tav, data: r.data, ci: +b.dataset.edit }; renderDatiTavola(r, t); }));
  $$("[data-cancel]", el).forEach((b) => b.addEventListener("click", () => { S.edit = null; renderDatiTavola(r, t); }));
  $$("[data-save]", el).forEach((b) => b.addEventListener("click", () => salvaEdit(r, +b.dataset.save)));
  $$("[data-reset]", el).forEach((b) => b.addEventListener("click", () => ripristinaEdit(r, +b.dataset.reset)));
}
const parseIt = (s) => { const t = String(s).trim().replace(/\s/g, "").replace(/\./g, "").replace(",", "."); return t === "" || t === "-" ? NaN : Number(t); };
async function salvaEdit(r, ci) {
  const c = r.cubi[ci]; const key = r.tav + "|" + r.data;
  const lista = [...(S.mod[key] || [])];
  const upsert = (voce, k, campo, v, orig) => {
    const i = lista.findIndex((m) => m.voce === voce && m.k === k && (m.campo || null) === (campo || null));
    if (Math.abs(v - orig) < 1e-9) { if (i >= 0) lista.splice(i, 1); return; }
    const m = { voce, k, v, orig }; if (campo) m.campo = campo;
    if (i >= 0) lista[i] = m; else lista.push(m);
  };
  let n = 0, errore = null;
  const box = $(`#dtDati`);
  if (c.obs) {
    $$(`.card.editing input.ed[data-o]`, box).forEach((inp) => {
      const o = c.obs[+inp.dataset.o]; const v = parseIt(inp.value);
      if (!Number.isFinite(v)) { errore = errore || inp; return; }
      const vr = Math.round(v * 10 ** c.dec) / 10 ** c.dec;
      if (Math.abs(vr - o.v) > 1e-9) { n++; upsert(c.voce, JSON.stringify(o.dims), null, vr, o._mod ? o._orig : o.v); }
    });
  } else {
    $$(`.card.editing input.ed[data-ri]`, box).forEach((inp) => {
      const o = c.righe[+inp.dataset.ri]; const campo = inp.dataset.campo; const dec = StatMotore.NUMDEC[campo]; const v = parseIt(inp.value);
      if (!Number.isFinite(v)) { errore = errore || inp; return; }
      const vr = Math.round(v * 10 ** dec) / 10 ** dec;
      if (Math.abs(vr - o[campo]) > 1e-9) { n++; upsert(c.voce, S.M.chiaveRiga(o), campo, vr, o._orig && o._orig[campo] !== undefined ? o._orig[campo] : o[campo]); }
    });
  }
  if (errore) { errore.focus(); toast("Valore non numerico: correggilo prima di salvare", true); return; }
  if (!n) { S.edit = null; renderDettaglio(); toast("Nessun valore cambiato"); return; }
  const nota = await chiediNota({ titolo: `Salva ${n} ${n === 1 ? "valore modificato" : "valori modificati"}`, testo: `Voce ${esc(c.voce)} · ${esc(c.desc)}. La tavola torna in stato Elaborata e i controlli vengono rieseguiti.`, etichetta: "Nota della modifica", obbligatoria: true, conferma: "Salva modifiche" });
  if (nota === null) return;
  await registraModifiche(r, lista, nota, `Modifica manuale ${c.voce}: ${n} ${n === 1 ? "valore" : "valori"}`);
}
async function ripristinaEdit(r, ci) {
  const c = r.cubi[ci]; const key = r.tav + "|" + r.data;
  const nota = await chiediNota({ titolo: "Ripristina i valori calcolati", testo: `Le modifiche manuali della voce ${esc(c.voce)} vengono annullate e tornano i valori calcolati dai dati del fondo.`, etichetta: "Motivo", obbligatoria: true, conferma: "Ripristina" });
  if (nota === null) return;
  await registraModifiche(r, (S.mod[key] || []).filter((m) => m.voce !== c.voce), nota, `Ripristinati i valori calcolati di ${c.voce}`);
}
async function registraModifiche(r, lista, nota, azione) {
  const key = r.tav + "|" + r.data; const k2 = keyOf(r.tav, r.data);
  const doc = { tav: r.tav, data: r.data, valori: lista, aggiornato_il: nowIso(), storia: [...(((S.modDocs || {})[key] || {}).storia || []), { ts: nowIso(), ruolo: S.ruolo, nota, azione }].slice(-30) };
  S.mod = { ...S.mod, [key]: lista }; S.modDocs = { ...(S.modDocs || {}), [key]: doc };
  try { if (S.db) await S.db.collection("modifiche").doc(k2).set(doc); }
  catch (e) { toast("Modifiche non salvate: " + (e.message || e), true); return; }
  S.M.svuotaCache(); S.edit = null;
  const nr = S.M.calcola(r.tav, r.data); const prev = S.stati.get(k2);
  const rec = { ...(prev || { tav: r.tav, data: r.data, survey: nr.survey }), stato: "elaborata", esito: nr.esito, n_err: nr.controlli.filter((x) => x.livello === "errore").length, n_avv: nr.controlli.filter((x) => x.livello === "avviso").length, osservazioni: nr.osservazioni, impronta: nr.impronta, aggiornato_il: nowIso(), ruolo: S.ruolo, storia: storia(prev, azione, nota) };
  try { await salvaStato(k2, rec); } catch (e) { toast("Stato non salvato: " + (e.message || e), true); }
  const t = CATALOGO.find((x) => x.id === r.tav);
  await logEvento(`Tav. ${t.codice} ${etichettaData(t.per, r.data)}: ${azione.toLowerCase()} — ${nota}`);
  toast("Modifiche salvate"); renderDettaglio(); renderCounts();
}
// Vista "Formato Covip" (schema del Manuale): voci in righe, comparti o mandati in colonna, variabili di
// classificazione come nel Manuale; righe disaggregate come tracciato con le variabili in colonna.
const STRUTT = new Set(["COD_FONDO", "COD_SEZIONE", "COD_COMPARTO", "COD_MANDATO", "COD_CL_QUOTA"]);
function varDesc(k) { const dm = StatMotore.DIMDOM[k]; return `${k}${dm && dm.startsWith("D0") ? ` (${dm})` : ""}`; }
function renderSchema(r, t) {
  const el = $("#dtDati"); const F = S.D.fondo; const DL = StatMotore.DIMLAB;
  const head = `<div class="mn-title"><span>Tav. ${esc(t.codice)}</span><b>${esc(t.titolo.toUpperCase())}</b><span class="mn-sub">${esc(r.survey)} · ${esc(SURVEY[t.survey].nome)} · data contabile ${fmtDate(r.data)}</span></div>`;
  if (!r.cubi.length) { el.innerHTML = `<div class="card manuale">${head}<p class="muted" style="margin:0">Nessun dato da segnalare per questo periodo.</p></div>`; return; }
  if (r.cubi[0].obs) {
    const blocchi = [
      { k: "fondo", t: "Dati a livello di fondo", cols: [{ id: null, l: "Fondo" }], of: (o) => null, sel: (c) => !c.obs.some((o) => "COD_COMPARTO" in o.dims) },
      { k: "comparto", t: "Dati a livello di comparto", cols: F.comparti.map((c) => ({ id: c.cod, l: `${c.nome}`, s: c.cod })), of: (o) => o.dims.COD_COMPARTO, sel: (c) => c.obs.some((o) => "COD_COMPARTO" in o.dims) && !c.obs.some((o) => "COD_MANDATO" in o.dims) },
      { k: "mandato", t: "Dati a livello di mandato di gestione", cols: F.mandati.map((m) => ({ id: m.cod, l: m.gestore.replace(/ (S\.p\.A\.|SGR|S\.A\.).*$/, ""), s: m.cod })), of: (o) => o.dims.COD_MANDATO, sel: (c) => c.obs.some((o) => "COD_MANDATO" in o.dims) },
    ];
    let html = "";
    for (const b of blocchi) {
      const cubi = r.cubi.filter(b.sel); if (!cubi.length) continue;
      const cols = b.cols.filter((c) => c.id === null || cubi.some((cu) => cu.obs.some((o) => b.of(o) === c.id)));
      const tot = cols.length > 1;
      let rows = "";
      for (const c of cubi) {
        const vars = [...new Set(c.obs.flatMap((o) => Object.keys(o.dims)).filter((k) => !STRUTT.has(k)))];
        const add = c.unita !== "%" && !["C0000700", "C0012300"].includes(c.voce);
        const cell = (obs) => { if (!obs.length) return ""; const v = obs.reduce((s, o) => s + o.v, 0); return fmtNum(v, c.dec); };
        const td = (obs, cls = "") => `<td class="r num ${cls} ${obs.some((o) => o._mod) ? "mod" : ""}" ${obs.some((o) => o._mod) ? 'title="Contiene valori modificati a mano"' : ""}>${cell(obs)}</td>`;
        const val = (filt) => cols.map((col) => td(c.obs.filter((o) => (col.id === null || b.of(o) === col.id) && filt(o)))).join("") + (tot ? (add ? td(c.obs.filter(filt), "tot") : '<td class="r num tot"></td>') : "");
        const sub = vars.length ? [...new Map(c.obs.map((o) => [JSON.stringify(vars.map((v) => o.dims[v])), o])).values()].sort((a, b) => vars.map((v) => String(a.dims[v]).padStart(6, "0")).join("|").localeCompare(vars.map((v) => String(b.dims[v]).padStart(6, "0")).join("|"))) : [];
        rows += `<tr class="${sub.length ? "mn-voce" : ""}"><td class="mono">${esc(c.voce.slice(0, 6))}</td><td class="mono">${esc(c.voce.slice(6))}</td><td>${esc(c.desc)}<span class="mn-u">${esc(c.unita)}</span></td><td class="mn-var">${vars.map((v) => esc(varDesc(v))).join("<br>") || "—"}</td>${sub.length && add ? val(() => true) : sub.length ? cols.map(() => "<td></td>").join("") + (tot ? "<td></td>" : "") : val(() => true)}</tr>`;
        for (const o of sub) {
          const key = vars.map((v) => o.dims[v]);
          rows += `<tr class="mn-sub"><td></td><td></td><td>${vars.map((v, i) => esc(S.M.decodifica(v, key[i]))).join(" · ")}</td><td></td>${val((x) => vars.every((v, i) => x.dims[v] === key[i]))}</tr>`;
        }
      }
      html += `<div class="mn-block">${esc(b.t)}</div><div class="tbl-wrap mn-wrap"><table class="mn"><thead><tr><th>Voce</th><th>Sott.</th><th>Descrizione</th><th>Variabili di classificazione</th>${cols.map((c) => `<th class="r">${esc(c.l)}${c.s ? `<div class="mono mn-cod">${esc(c.s)}</div>` : ""}</th>`).join("")}${tot ? '<th class="r">Totale</th>' : ""}</tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    el.innerHTML = `<div class="card manuale">${head}${html}<p class="muted" style="margin:0;font-size:12.5px">Importi in euro, numeri in unità, percentuali con due decimali. Le variabili strutturali (COD_FONDO ${F.cod_fondo}, COD_SEZIONE ${F.sezioni[0].cod}, COD_COMPARTO, COD_MANDATO) sono in colonna.</p></div>`;
    return;
  }
  // disaggregate e strutturali: tracciato con le variabili in colonna
  el.innerHTML = `<div class="card manuale">${head}${r.cubi.map((c, ci) => {
    const cols = [...new Set(c.righe.slice(0, 50).flatMap((o) => Object.keys(o)))].filter((k) => !k.startsWith("_"));
    return `<div class="mn-block">Riga ${esc(c.voce)} · ${esc(c.desc)} <span class="muted" style="font-weight:500">· ${fmtNum(c.righe.length)} righe</span></div>
      ${c.righe.length > 25 ? `<input class="input" data-q="${ci}" placeholder="Cerca nelle righe…" style="max-width:260px">` : ""}
      <div class="tbl-wrap mn-wrap" style="max-height:56vh"><table class="mn"><thead><tr>${cols.map((k) => `<th class="${StatMotore.NUMDEC[k] !== undefined ? "r" : ""}"><span class="mono">${esc(k)}</span><div class="mn-cod">${esc(DL[k] || "")}${StatMotore.DIMDOM[k] && StatMotore.DIMDOM[k].startsWith("D0") ? " · " + esc(StatMotore.DIMDOM[k]) : ""}</div></th>`).join("")}</tr></thead><tbody data-body="${ci}"></tbody></table></div>
      <div class="pager" data-pager="${ci}"></div>`;
  }).join("")}</div>`;
  r.cubi.forEach((c, ci) => drawRighe(c, ci));
  $$("[data-q]", el).forEach((inp) => inp.addEventListener("input", () => { S.detailPage[inp.dataset.q] = { p: 0, q: inp.value.trim().toLowerCase() }; drawRighe(r.cubi[+inp.dataset.q], +inp.dataset.q); }));
}
function drawRighe(c, ci, ed = false) {
  const ND = StatMotore.NUMDEC;
  const st = S.detailPage[ci] || { p: 0, q: "" };
  const cols = [...new Set(c.righe.slice(0, 50).flatMap((o) => Object.keys(o)))].filter((k) => !k.startsWith("_"));
  const rows = st.q ? c.righe.filter((o) => cols.some((k) => String(o[k] ?? "").toLowerCase().includes(st.q))) : c.righe;
  const PS = 25, pages = Math.max(1, Math.ceil(rows.length / PS)), p = Math.min(st.p, pages - 1);
  const cella = (o, k) => {
    if (ND[k] === undefined) return `<td>${esc(S.M.decodifica(k, o[k]))}</td>`;
    const mod = o._orig && o._orig[k] !== undefined;
    const ri = c.righe.indexOf(o);
    return `<td class="r num ${mod ? "mod" : ""}" ${mod ? `title="Valore calcolato: ${esc(fmtNum(o._orig[k], ND[k]))}"` : ""}>${ed ? `<input class="ed" data-ri="${ri}" data-campo="${k}" value="${esc(fmtNum(o[k], ND[k]))}" inputmode="decimal" aria-label="${esc(k)}">` : esc(fmtNum(o[k], ND[k]))}</td>`;
  };
  $(`[data-body="${ci}"]`).innerHTML = rows.slice(p * PS, p * PS + PS).map((o) => `<tr${o._rett ? ' class="sel"' : ""}>${cols.map((k) => cella(o, k)).join("")}</tr>`).join("") || `<tr><td colspan="${cols.length}" class="muted">Nessuna riga.</td></tr>`;
  const pg = $(`[data-pager="${ci}"]`);
  pg.innerHTML = pages > 1 ? `<span class="muted">${fmtNum(rows.length)} righe · pagina ${p + 1} di ${pages}</span><button class="btn small" data-pp="-1" ${p && !ed ? "" : "disabled"}>←</button><button class="btn small" data-pp="1" ${p < pages - 1 && !ed ? "" : "disabled"}>→</button>` : "";
  $$("[data-pp]", pg).forEach((b) => b.addEventListener("click", () => { S.detailPage[ci] = { ...st, p: p + +b.dataset.pp }; drawRighe(c, ci, ed); }));
}

async function elaboraSingola(tav, data) {
  const r = S.M.calcola(tav, data); const key = keyOf(tav, data); const prev = S.stati.get(key);
  const rec = { tav, data, survey: r.survey, stato: "elaborata", esito: r.esito, n_err: r.controlli.filter((c) => c.livello === "errore").length, n_avv: r.controlli.filter((c) => c.livello === "avviso").length, osservazioni: r.osservazioni, impronta: r.impronta, elaborazione: "singola", aggiornato_il: nowIso(), ruolo: S.ruolo, storia: storia(prev, prev ? "Rielaborata" : "Elaborata", `${r.osservazioni} osservazioni · ${ESITI[r.esito][1].toLowerCase()}`) };
  try { await salvaStato(key, rec); await logEvento(`Tav. ${CATALOGO.find((x) => x.id === tav).codice} ${etichettaData(CATALOGO.find((x) => x.id === tav).per, data)} elaborata`); toast("Tavola elaborata"); }
  catch (e) { toast("Salvataggio non riuscito: " + (e.message || e), true); }
  renderDettaglio(); renderCounts();
}
async function transizione(tav, data, verso, azione, nOpts) {
  const key = keyOf(tav, data); const prev0 = S.stati.get(key);
  const nota = await chiediNota({ conferma: nOpts.conferma || nOpts.titolo, ...nOpts });
  if (nota === null) return;
  const prev = S.stati.get(key) || prev0;
  const r = S.M.calcola(tav, data);
  const cambiato = prev.impronta !== r.impronta;
  // Se i dati sono cambiati dopo l'ultimo passaggio, chi invia o approva la verifica registra i valori attuali;
  // l'autorizzazione alla validazione invece richiede una nuova verifica.
  if (cambiato && verso === "validata") { toast("I dati sono cambiati dopo la verifica: rimanda la tavola in verifica", true); return; }
  if (cambiato && (verso === "in_verifica" || verso === "verificata") && r.esito === "errore") { toast("Con i dati attuali la tavola ha errori bloccanti: va respinta e corretta", true); return; }
  const notaStoria = cambiato ? `${nota ? nota + " · " : ""}dati aggiornati (impronta ${prev.impronta} → ${r.impronta})` : nota;
  const rec = { ...prev, ...(cambiato ? datiCorrenti(r) : {}), stato: verso, aggiornato_il: nowIso(), ruolo: S.ruolo, storia: storia(prev, azione, notaStoria) };
  if (verso === "verificata") rec.nota_verifica = nota;
  if (verso === "validata") rec.validata_il = nowIso();
  try {
    await salvaStato(key, rec);
    const t = CATALOGO.find((x) => x.id === tav);
    await logEvento(`Tav. ${t.codice} ${etichettaData(t.per, data)}: ${azione.toLowerCase()}${nota ? ` — ${nota}` : ""}`);
    toast(azione);
  } catch (e) { toast("Salvataggio non riuscito: " + (e.message || e), true); }
  renderTab();
}
async function applicaRettifica(fix, tav, data) {
  const nota = await chiediNota({ titolo: "Applica la rettifica", testo: esc(fix.label) + ". La correzione resta registrata e la tavola viene rielaborata con il nuovo dato, insieme alle altre tavole della stessa data che ne dipendono.", etichetta: "Motivazione", obbligatoria: true, conferma: "Applica" });
  if (nota === null) return;
  const rec = { id: fix.id, descrizione: fix.label, nota, ruolo: S.ruolo, applicata_il: nowIso(), tav, data };
  S.rett = { ...S.rett, [fix.id]: rec };
  try { if (S.db) await S.db.collection("rettifiche").doc(fix.id.replace(/[^A-Za-z0-9_-]/g, "_")).set(rec); }
  catch (e) { toast("Rettifica non salvata: " + (e.message || e), true); return; }
  S.M.svuotaCache();
  // rielabora le tavole della stessa data contabile non ancora validate
  for (const t of APPL) {
    if (!S.M.date(t.id, [+data.slice(0, 4)]).includes(data)) continue;
    const k = keyOf(t.id, data); const prev = S.stati.get(k);
    if (!prev || prev.stato === "validata") continue;
    const r = S.M.calcola(t.id, data);
    if (r.impronta === prev.impronta && r.esito === prev.esito) continue;
    await salvaStato(k, { ...prev, stato: ["in_verifica", "verificata"].includes(prev.stato) ? "elaborata" : prev.stato, esito: r.esito, n_err: r.controlli.filter((c) => c.livello === "errore").length, n_avv: r.controlli.filter((c) => c.livello === "avviso").length, osservazioni: r.osservazioni, impronta: r.impronta, aggiornato_il: nowIso(), ruolo: S.ruolo, storia: storia(prev, "Rielaborata dopo rettifica", fix.label) });
  }
  await logEvento(`Rettifica applicata: ${fix.label} — ${nota}`);
  toast("Rettifica applicata"); renderDettaglio(); renderCounts();
}

// ------------------------------------------------------------------ PRODUZIONE XML
function statoAdempimento(a) {
  const st = a.tav.map((t) => statoDi(t.id, a.d));
  const val = st.filter((r) => r && r.stato === "validata").length;
  const elab = st.filter((r) => r).length;
  const cambiate = a.tav.filter((t) => { const r = statoDi(t.id, a.d); return r && r.stato === "validata" && S.M.calcola(t.id, a.d).impronta !== r.impronta; });
  return { val, elab, tot: a.tav.length, pronto: val === a.tav.length && !cambiate.length, cambiate };
}
function renderXml() {
  const ad = adempimenti();
  const bozza = $("#xmBozza").checked;
  const canProd = S.ruolo !== "verificatore";
  $("#xmRows").innerHTML = ad.map((a, i) => {
    const s = statoAdempimento(a);
    const last = S.xml.filter((x) => x.survey === a.code && x.data === a.d)[0];
    const pct = Math.round((s.val / s.tot) * 100);
    const ok = canProd && (s.pronto || (bozza && s.elab > 0));
    const late = a.scad < OGGI && !xmlDi(a.code, a.d).length;
    return `<tr><td><span class="sv-tag">${esc(a.code)}</span> <span class="muted">${esc(SURVEY[a.sv].nome)}</span></td><td>${fmtDate(a.d)} <span class="muted" style="font-size:12px">${esc(etichettaData(SURVEY[a.sv].per, a.d))}</span></td>
      <td>${a.tav.map((t) => { const r = statoDi(t.id, a.d); return `<span class="tag ${r && r.stato === "validata" ? "list" : r && r.esito === "errore" ? "ko" : ""}" title="${esc(t.titolo + " · " + STATI[r ? r.stato : "da"].t)}">${esc(t.codice)}</span>`; }).join("")}</td>
      <td><div class="mini-bar ${pct === 100 ? "done" : ""}"><i style="width:${pct}%"></i></div><span class="muted" style="font-size:12px">${s.val}/${s.tot} validate${s.cambiate.length ? ` · <b style="color:var(--accent)">${s.cambiate.length} con dati cambiati</b>` : ""}</span></td>
      <td>${last ? `<span class="pill ${last.bozza ? "warn" : "on"}">${last.bozza ? "Bozza" : "Definitivo di prova"}</span><div class="muted" style="font-size:12px">${fmtDateTime(last.creato_il)}</div>` : '<span class="muted">—</span>'}</td>
      <td><span class="${late ? "pill ko" : "num"}">${fmtDate(a.scad)}</span></td>
      <td class="actions"><button class="btn small ${s.pronto ? "brand" : ""}" data-gen="${i}" ${ok ? "" : "disabled"} title="${esc(!canProd ? "Richiede il ruolo Operatore o Responsabile" : s.pronto ? "" : bozza ? "Nessuna tavola elaborata" : "Servono tutte le tavole validate, oppure abilita il file di bozza")}">${s.pronto ? "Genera XML" : "Genera bozza"}</button></td></tr>`;
  }).join("");
  $$("#xmRows [data-gen]").forEach((b) => b.addEventListener("click", async () => { b.disabled = true; b.innerHTML = '<span class="spinner"></span>'; await generaXml(ad[+b.dataset.gen]); renderXml(); }));
  $("#xmAll").disabled = !canProd;
}
$("#xmBozza").addEventListener("change", renderXml);
$("#xmAll").addEventListener("click", async () => {
  const pronti = adempimenti().filter((a) => statoAdempimento(a).pronto && !xmlDi(a.code, a.d).length);
  if (!pronti.length) { toast("Nessuna rilevazione pronta senza file: valida prima le tavole"); return; }
  $("#xmAll").disabled = true;
  for (const a of pronti) await generaXml(a, true);
  await logEvento(`Prodotti ${pronti.length} file XML del ${S.anno}`);
  toast(`${pronti.length} file XML prodotti`); $("#xmAll").disabled = false; renderXml();
});

async function generaXml(a, silenzioso = false) {
  const s = statoAdempimento(a);
  const bozza = !s.pronto;
  const ris = a.tav.filter((t) => !bozza || statoDi(t.id, a.d)).map((t) => S.M.calcola(t.id, a.d));
  const out = StatXml.costruisci({ survey: a.code, ente: S.D.fondo.ente_segnalante, data: a.d, risultati: ris, numdec: NUMDEC });
  const nome = StatXml.nomeFile(S.D.fondo.ente_segnalante, a.code, a.d).replace(/\.xml$/, bozza ? "_BOZZA.xml" : ".xml");
  const v = validaXml(out.xml, { survey: a.code, data: a.d });
  const rec = { nome, survey: a.code, data: a.d, anno: +a.d.slice(0, 4), bozza, cubi: out.cubi, osservazioni: out.osservazioni, vuota: out.vuota, dimensione: new Blob([out.xml]).size, sha256: await sha256(out.xml), creato_il: nowIso(), ruolo: S.ruolo, tavole: ris.map((r) => ({ tav: r.tav, impronta: r.impronta })), validazione: { ok: v.ok, errori: v.errori.slice(0, 10), avvisi: v.avvisi.slice(0, 10), il: nowIso() } };
  try {
    if (S.db && S.assets) {
      const asset = await S.assets.upload(new Blob([out.xml], { type: "text/plain" }));
      rec.asset_id = asset.id; rec.asset_url = asset.url;
      await S.db.collection("xml").doc().set(rec);
    } else {
      rec.id = "mem-" + Date.now(); rec.locale = true; S.memXml.set(rec.id, out.xml); S.xml.unshift(rec);
    }
    if (!v.ok) toast(`${nome}: validazione XSD non superata (${v.errori.length} errori)`, true);
    if (!silenzioso) { await logEvento(`File XML ${nome} prodotto (${fmtNum(out.osservazioni)} osservazioni${bozza ? ", bozza" : ""})`); toast(`${nome} salvato nello Storage`); }
  } catch (e) { toast("Produzione non riuscita: " + (e && e.code === "quota_exceeded" ? "spazio esaurito" : e.message || e), true); }
}
S.memXml = new Map();
const parseXml = (t) => new DOMParser().parseFromString(t, "application/xml");
const validaXml = (txt, atteso) => StatXml.valida(txt, parseXml, atteso);
const pillXsd = (v) => (!v ? '<span class="muted">—</span>' : v.ok ? `<span class="pill on" title="${esc((v.avvisi || []).join(" · "))}">Conforme</span>` : `<span class="pill ko" title="${esc((v.errori || []).join(" · "))}">Non conforme</span>`);

// ------------------------------------------------------------------ STORAGE
async function testoXml(x) {
  if (x.locale) return S.memXml.get(x.id);
  const r = await fetch(x.asset_url || "/_blob/" + x.asset_id);
  if (!r.ok) throw new Error("File non raggiungibile");
  return r.text();
}
function coerenza(x) {
  if (x.bozza) return '<span class="pill warn">Bozza</span>';
  const ko = (x.tavole || []).filter((t) => { const r = statoDi(t.tav, x.data); return !r || r.stato !== "validata" || r.impronta !== t.impronta; });
  return ko.length ? `<span class="pill ko" title="${esc(ko.map((t) => t.tav).join(", "))}">Superato</span>` : '<span class="pill on">Allineato</span>';
}
function renderStorage() {
  const lst = S.xml.filter((x) => x.anno === S.anno);
  const tot = lst.reduce((t, x) => t + (x.dimensione || 0), 0);
  $("#stTiles").innerHTML = `
    <div class="tile"><span class="lab">File ${S.anno}</span><span class="big num">${lst.length}</span><span class="sub">${lst.filter((x) => !x.bozza).length} definitivi di prova · ${lst.filter((x) => x.bozza).length} bozze</span></div>
    <div class="tile"><span class="lab">Osservazioni</span><span class="big num">${fmtNum(lst.reduce((t, x) => t + x.osservazioni, 0))}</span><span class="sub">in ${fmtNum(lst.reduce((t, x) => t + x.cubi, 0))} cubi</span></div>
    <div class="tile"><span class="lab">Spazio occupato</span><span class="big num">${fmtSize(tot)}</span><span class="sub">${S.persist ? "nell'archivio dell'app" : "solo in questa sessione"}</span></div>`;
  $("#stRows").innerHTML = lst.length ? lst.map((x) => `<tr><td class="mono"><b>${esc(x.nome)}</b></td><td><span class="sv-tag">${esc(x.survey)}</span></td><td>${fmtDate(x.data)}</td><td>${x.vuota ? "Segnalazione vuota" : "Sostitutiva"}</td><td class="r num">${fmtNum(x.cubi)}</td><td class="r num">${fmtNum(x.osservazioni)}</td><td class="r num">${fmtSize(x.dimensione)}</td><td style="font-size:12.5px">${fmtDateTime(x.creato_il)}<div class="muted">${esc(RUOLI[x.ruolo] || "")}</div></td><td>${pillXsd(x.validazione)}</td><td>${coerenza(x)}</td>
    <td class="actions"><button class="btn small" data-view="${esc(x.id)}">Apri</button><button class="btn small" data-dl="${esc(x.id)}">Scarica</button>${S.assets || x.locale ? `<button class="btn small" data-del="${esc(x.id)}" title="Elimina">×</button>` : ""}</td></tr>`).join("")
    : `<tr><td colspan="11" class="muted">Nessun file XML per il ${S.anno}: producili dalla sezione Produzione XML.</td></tr>`;
  const byId = (id) => S.xml.find((x) => x.id === id);
  $$("#stRows [data-view]").forEach((b) => b.addEventListener("click", () => vediXml(byId(b.dataset.view))));
  $$("#stRows [data-dl]").forEach((b) => b.addEventListener("click", async () => { const x = byId(b.dataset.dl); try { saveFile(x.nome, new Blob([await testoXml(x)], { type: "application/xml" })); } catch (e) { toast(e.message, true); } }));
  $$("#stRows [data-del]").forEach((b) => b.addEventListener("click", () => eliminaXml(byId(b.dataset.del))));
}
function evidenzia(xml) {
  return esc(xml).replace(/(&lt;\/?)([\w:]+)/g, '$1<span class="tg">$2</span>').replace(/([\w:]+)=(&quot;)(.*?)(&quot;)/g, '<span class="at">$1</span>=$2<span class="vl">$3</span>$4');
}
async function vediXml(x) {
  modal(`<div class="box-head"><div><div class="eyebrow">${esc(x.survey)} · ${fmtDate(x.data)}</div><h2 class="mono">${esc(x.nome)}</h2></div><button class="btn small" data-close>Chiudi</button></div><div class="loading"><span class="spinner dark"></span> Lettura del file…</div>`);
  try {
    const txt = await testoXml(x);
    const lines = txt.split("\n");
    $("#modalBox").innerHTML = `<div class="box-head"><div><div class="eyebrow">${esc(x.survey)} · ${fmtDate(x.data)} · ${x.bozza ? "bozza" : "definitivo di prova"}</div><h2 class="mono">${esc(x.nome)}</h2>
      <p class="muted" style="margin:6px 0 0">${fmtNum(x.cubi)} cubi · ${fmtNum(x.osservazioni)} osservazioni · ${fmtSize(x.dimensione)} · SHA-256 <span class="mono">${esc((x.sha256 || "").slice(0, 16))}…</span>${lines.length > 400 ? ` · prime 400 righe di ${fmtNum(lines.length)}` : ""}</p></div><button class="btn small" data-close>Chiudi</button></div>
      ${(() => { const v = validaXml(txt, { survey: x.survey, data: x.data }); return v.ok ? `<div class="banner ok">Validazione con message.xsd e cube.xsd superata: ${fmtNum(v.cubi)} cubi, ${fmtNum(v.osservazioni)} osservazioni, intestazione e chiavi coerenti${v.avvisi.length ? ` · ${v.avvisi.length} avvisi` : ""}.</div>` : `<div class="banner err"><b>Validazione non superata.</b> ${v.errori.slice(0, 6).map(esc).join(" · ")}</div>`; })()}
      <div class="imp"><span class="muted" style="font-size:12.5px;margin-right:4px">Impronte delle tavole:</span>${(x.tavole || []).map((t) => `<span class="tag">${esc(CATALOGO.find((c) => c.id === t.tav)?.codice || t.tav)} · ${esc(t.impronta)}</span>`).join("")}</div>
      <pre class="xml">${evidenzia(lines.slice(0, 400).join("\n"))}</pre>
      <div class="actions-row" style="justify-content:flex-end"><button class="btn" id="mCopy">Copia</button><button class="btn brand" id="mDl">Scarica</button></div>`;
    $$("[data-close]", $("#modalBox")).forEach((b) => b.addEventListener("click", closeModal));
    $("#mDl").addEventListener("click", () => saveFile(x.nome, new Blob([txt], { type: "application/xml" })));
    $("#mCopy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(txt); toast("XML copiato"); } catch { toast("Copia non consentita in questa vista", true); } });
  } catch (e) { $("#modalBox").innerHTML += `<div class="banner err">${esc(e.message || e)}</div>`; }
}
function eliminaXml(x) {
  modal(`<div class="box-head"><h2>Eliminare ${esc(x.nome)}?</h2><button class="btn small" data-close>Chiudi</button></div><p style="margin:0">Il file viene rimosso dallo Storage e non si può recuperare; le tavole e i loro stati restano invariati.</p>
    <div class="actions-row" style="justify-content:flex-end"><button class="btn" data-close>Annulla</button><button class="btn primary" id="mDel">Elimina</button></div>`);
  $("#mDel").addEventListener("click", async () => {
    closeModal();
    try {
      if (x.locale) { S.xml = S.xml.filter((y) => y.id !== x.id); S.memXml.delete(x.id); }
      else { if (S.assets && x.asset_id) await S.assets.delete(x.asset_id).catch(() => {}); await S.db.doc("xml/" + x.id).delete(); }
      await logEvento(`File XML ${x.nome} eliminato`); toast("File eliminato"); renderStorage();
    } catch (e) { toast("Eliminazione non riuscita: " + (e.message || e), true); }
  });
}
$("#stZip").addEventListener("click", async () => {
  const lst = S.xml.filter((x) => x.anno === S.anno);
  if (!lst.length) { toast("Nessun file da archiviare"); return; }
  if (!window.JSZip) { toast("Libreria ZIP non disponibile", true); return; }
  const btn = $("#stZip"); btn.disabled = true; btn.innerHTML = '<span class="spinner dark"></span> Preparazione…';
  try {
    const zip = new JSZip();
    const rows = [["File", "Rilevazione", "Data contabile", "Tipo", "Cubi", "Osservazioni", "SHA-256", "Prodotto"]];
    for (const x of lst) { zip.file(x.nome, await testoXml(x)); rows.push([x.nome, x.survey, x.data, x.bozza ? "Bozza" : "Definitivo di prova", x.cubi, x.osservazioni, x.sha256, x.creato_il]); }
    zip.file("riepilogo.csv", "﻿" + rows.map((r) => r.join(";")).join("\n"));
    const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
    await saveFile(`StatificIO_XML_${S.D.fondo.ente_segnalante}_${S.anno}.zip`, blob);
  } catch (e) { toast("Archivio non riuscito: " + (e.message || e), true); }
  finally { btn.disabled = false; btn.textContent = "Scarica ZIP dell'anno"; }
});

// schemi e validazione di un file esterno
$$("[data-schema]").forEach((b) => b.addEventListener("click", async () => { try { const r = await fetch("schemi/" + b.dataset.schema); if (!r.ok) throw new Error("file non disponibile"); saveFile(b.dataset.schema, new Blob([await r.text()], { type: "application/xml" })); } catch (e) { toast(e.message, true); } }));
async function validaEsterno(file) {
  if (!file) return;
  if (file.size > 60 * 1048576) { toast("File troppo grande (massimo 60 MB)", true); return; }
  $("#xvOut").innerHTML = '<div class="loading"><span class="spinner dark"></span> Validazione…</div>';
  await tick();
  const v = validaXml(await file.text(), {});
  $("#xvOut").innerHTML = `<div class="banner ${v.ok ? "ok" : "err"}"><b>${esc(file.name)}</b> · ${v.ok ? "conforme a message.xsd e cube.xsd" : "non conforme"} · survey ${esc(v.survey || "—")} · data ${esc(v.data || "—")} · ${fmtNum(v.cubi)} cubi, ${fmtNum(v.osservazioni)} osservazioni</div>
    ${v.errori.length ? `<div class="tbl-wrap"><table><thead><tr><th>Errori${v.errori.length >= 50 ? " (primi 50)" : ""}</th></tr></thead><tbody>${v.errori.map((e) => `<tr><td>${esc(e)}</td></tr>`).join("")}</tbody></table></div>` : ""}
    ${v.avvisi.length ? `<div class="tbl-wrap"><table><thead><tr><th>Avvisi</th></tr></thead><tbody>${v.avvisi.map((e) => `<tr><td>${esc(e)}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
}
$("#xvDrop").addEventListener("click", () => $("#xvFile").click());
$("#xvDrop").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#xvFile").click(); } });
$("#xvFile").addEventListener("change", () => { validaEsterno($("#xvFile").files[0]); $("#xvFile").value = ""; });
$("#xvDrop").addEventListener("dragover", (e) => { e.preventDefault(); $("#xvDrop").classList.add("over"); });
$("#xvDrop").addEventListener("dragleave", () => $("#xvDrop").classList.remove("over"));
$("#xvDrop").addEventListener("drop", (e) => { e.preventDefault(); $("#xvDrop").classList.remove("over"); validaEsterno(e.dataTransfer.files[0]); });

// ------------------------------------------------------------------ contatori
function renderCounts() {
  if (!S.M) return;
  const lst = items();
  $("#cntTav").textContent = lst.filter(({ t, d }) => { const r = statoDi(t.id, d); return r && ["in_verifica", "verificata"].includes(r.stato); }).length || lst.filter(({ t, d }) => codStato(t.id, d) === "validata").length + "/" + lst.length;
  $("#cntSto").textContent = S.xml.length;
  $("#cntDati").textContent = S.D.iscritti.length.toLocaleString("it-IT");
}

// ------------------------------------------------------------------ login
// Accesso con utente e password fissi (le stesse di Statements). È una porta d'ingresso, non
// una protezione dei dati: chi vede l'app lo decide la condivisione dell'artifact.
const CRED_SHA256 = "c21b831ba0e78d04acdad6c3e42e44c75449f8962f2d6f367908432fb6f4dbeb";
const AUTH_KEY = "statificio.auth";
async function sha256hex(str) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
const isLogged = () => { try { return sessionStorage.getItem(AUTH_KEY) === CRED_SHA256 || sessionStorage.getItem("statements.auth") === CRED_SHA256; } catch { return false; } };
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  let h = "";
  try { h = await sha256hex($("#lu").value.trim() + "\n" + $("#lp").value); } catch { h = ""; }
  if (h !== CRED_SHA256) { $("#loginErr").textContent = "Utente o password non corretti"; $("#lp").value = ""; $("#lp").focus(); return; }
  try { sessionStorage.setItem(AUTH_KEY, CRED_SHA256); } catch {}
  $("#loginErr").textContent = ""; $("#lp").value = "";
  enterApp();
});
$("#logout").addEventListener("click", () => {
  try { sessionStorage.removeItem(AUTH_KEY); } catch {}
  $("#app").classList.add("hidden"); $("#login").classList.remove("hidden"); $("#lu").focus();
});
let booted = false;
function enterApp() {
  $("#login").classList.add("hidden"); $("#app").classList.remove("hidden");
  if (!booted) { booted = true; boot(); }
}

// ------------------------------------------------------------------ avvio
async function caricaDati() {
  const files = ["fondo", "iscritti", "pensionati", "serie_mensili", "contabilita", "portafoglio", "reclami", "anomalie"];
  const out = {};
  await Promise.all(files.map(async (f) => {
    const r = await fetch(`data/${f}.json`);
    if (!r.ok) throw new Error(`data/${f}.json non disponibile`);
    const txt = await r.text(); S.sizes[f + ".json"] = txt.length; out[f] = JSON.parse(txt);
  }));
  return { fondo: out.fondo, iscritti: out.iscritti, pensionati: out.pensionati, serie: out.serie_mensili, contab: out.contabilita, portafoglio: out.portafoglio, reclami: out.reclami, anomalie: out.anomalie };
}
async function boot() {
  try { const a = +localStorage.getItem("statificio.anno"); if (ANNI.includes(a)) S.anno = a; } catch {}
  try { const r = localStorage.getItem("statificio.ruolo"); if (RUOLI[r]) S.ruolo = r; } catch {}
  try { if (localStorage.getItem("statificio.vista") === "schema") S.vista = "schema"; } catch {}
  renderAnni(); renderRuolo();
  let tab = "control";
  try { tab = localStorage.getItem("statificio.tab") || tab; } catch {}
  if (!["control", "dati", "prova", "tavole", "xml", "storage"].includes(tab)) tab = "control";
  $$("main > section").forEach((s) => s.classList.toggle("hidden", s.id !== "sec-" + tab));
  $$(".nav button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  $("#sec-" + tab).insertAdjacentHTML("afterbegin", '<div class="loading" id="bootLoading"><span class="spinner dark"></span> Caricamento dei file del fondo…</div>');
  connectStore();
  try {
    S.D = await caricaDati();
    S.M = StatMotore.creaMotore(S.D, { rettifiche: () => S.rett, modifiche: () => S.mod });
  } catch (e) {
    $("#bootLoading").outerHTML = `<div class="banner err">Impossibile caricare i dati del fondo: ${esc(e.message || e)}</div>`; return;
  }
  $("#bootLoading")?.remove();
  showTab(tab);
}

if (isLogged()) enterApp();
else { $("#login").classList.remove("hidden"); setTimeout(() => $("#lu").focus(), 50); }
}
