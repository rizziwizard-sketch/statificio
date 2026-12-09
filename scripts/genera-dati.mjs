// StatificIO - generatore dei dati sintetici di un fondo pensione negoziale (2025-2026).
// Uso: node scripts/genera-dati.mjs  ->  scrive i file in data/
// I dati sono inventati ma coerenti tra loro: le posizioni dei singoli iscritti, mese per mese,
// determinano patrimonio, contributi e flussi; il portafoglio del depositario quadra con la
// contabilità, tranne due anomalie volute (vedi ANOMALIE) che il processo di verifica deve intercettare.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------ rng deterministico
let seed = 20251231;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const wpick = (pairs) => { const t = pairs.reduce((s, p) => s + p[1], 0); let x = rnd() * t; for (const [v, w] of pairs) { if ((x -= w) <= 0) return v; } return pairs[pairs.length - 1][0]; };
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const pad = (n, l = 2) => String(n).padStart(l, "0");
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

const MESI = [];
for (const y of [2025, 2026]) for (let m = 1; m <= 12; m++) MESI.push({ y, m, key: `${y}-${pad(m)}`, fine: ymd(y, m, lastDay(y, m)) });
const TRIM = MESI.filter((x) => x.m % 3 === 0).map((x) => x.fine);

// ------------------------------------------------------------ struttura del fondo (Titolo II)
const ALBO = 999;
const fondo = {
  nota: "Dati sintetici di esempio generati da scripts/genera-dati.mjs: nessun riferimento a fondi reali.",
  ente_segnalante: "E99999",
  albo: ALBO,
  cod_fondo: 2000 + ALBO, // regola di costruzione: tipologia (2 = negoziale) + progressivo; es. COVIP 3001 per un fondo aperto
  denominazione: "Fondo Pensione Negoziale Esempio",
  codice_fiscale: "97000000001",
  lei: "8156009999EXAMPLE001",
  tipologia: 2, tipologia_desc: "Fondo pensione negoziale",
  forma_giuridica: "Associazione riconosciuta",
  indirizzo: "Via dell'Esempio 1, 00100 Roma",
  pec: "fondoesempio@pec.example.it",
  sito: "www.fondoesempio.example",
  depositario: { denominazione: "Banca Depositaria Esempio S.p.A.", lei: "8156009999DEPOSIT001" },
  service_amministrativo: "Service Previdenza Esempio S.r.l.",
  bacino_potenziali: 85000,
  sezioni: [{ cod: (2000 + ALBO) * 100 + 1, nome: "Sezione unica" }],
  comparti: [
    { id: "C1", cod: 29990101, nome: "Garantito", categoria: "Garantito", orizzonte: "Breve (fino a 5 anni)", quota0: 11.214, mu: 0.0022, sd: 0.004, liq: 0.035, garanzia: "Restituzione del capitale versato al verificarsi degli eventi previsti", rend_atteso: 1.6, var_rend: 2.1, prob_sotto: 18, duration: 2.8, max_az: 10, benchmark: [["ICE BofA 1-3 Year Euro Government Index", "G1D0", "MLG1D0", 90], ["MSCI World Index (net, EUR)", "MSDEWIN", "MSWRLD$", 10]], turnover: 0.42 },
    { id: "C2", cod: 29990102, nome: "Bilanciato", categoria: "Bilanciato", orizzonte: "Medio (5-10 anni)", quota0: 19.537, mu: 0.0038, sd: 0.012, liq: 0.025, garanzia: null, rend_atteso: 3.4, var_rend: 7.5, prob_sotto: 9, duration: 6.1, max_az: 45, benchmark: [["ICE BofA Euro Government Index", "EG00", "MLEG00", 45], ["ICE BofA Euro Corporate Index", "ER00", "MLER00", 20], ["MSCI World Index (net, EUR)", "MSDEWIN", "MSWRLD$", 35]], turnover: 0.58 },
    { id: "C3", cod: 29990103, nome: "Dinamico", categoria: "Azionario", orizzonte: "Lungo (oltre 10 anni)", quota0: 24.861, mu: 0.0055, sd: 0.021, liq: 0.02, garanzia: null, rend_atteso: 5.1, var_rend: 12.8, prob_sotto: 6, duration: 6.8, max_az: 80, benchmark: [["ICE BofA Euro Large Cap Index", "EMU0", "MLEMU0", 30], ["MSCI World Index (net, EUR)", "MSDEWIN", "MSWRLD$", 70]], turnover: 0.36 },
  ],
  mandati: [
    { cod: 2999010101, comparto: "C1", gestore: "Gestore Assicurativo Alfa S.p.A.", lei: "8156009999GESTALFA01", tipo: "Obbligazionario con garanzia", stile: "Attivo", quota: 1, comm_gest: 0.18, comm_inc: 0, inizio: "2023-07-01", fine: "2028-06-30", garanzia: true },
    { cod: 2999010201, comparto: "C2", gestore: "Beta Asset Management SGR S.p.A.", lei: "8156009999GESTBETA01", tipo: "Obbligazionario", stile: "Attivo", quota: 0.6, comm_gest: 0.08, comm_inc: 0, inizio: "2024-01-01", fine: "2028-12-31", garanzia: false },
    { cod: 2999010202, comparto: "C2", gestore: "Gamma Investimenti SGR S.p.A.", lei: "8156009999GESTGAMM01", tipo: "Azionario globale", stile: "Attivo", quota: 0.4, comm_gest: 0.12, comm_inc: 10, inizio: "2024-01-01", fine: "2028-12-31", garanzia: false },
    { cod: 2999010301, comparto: "C3", gestore: "Delta Global Investors S.A.", lei: "8156009999GESTDELT01", tipo: "Bilanciato azionario", stile: "Passivo", quota: 1, comm_gest: 0.06, comm_inc: 0, inizio: "2022-04-01", fine: "2027-03-31", garanzia: false },
  ],
  spese: { adesione: 10.33, adesione_az: 5.16, annua_fissa: 22, perc_patrimonio: 0, anticipazione: 15, trasferimento: 15, riscatto: 15, switch: 0, rita: 20 },
  prestazioni_accessorie: { presenti: false, nota: "Il fondo non prevede prestazioni assicurative accessorie" },
  rendite: { convenzione: "Compagnia Vita Esempio S.p.A.", tipi: ["Vitalizia immediata", "Reversibile", "Certa per 5 o 10 anni e poi vitalizia", "Con restituzione del montante residuo", "LTC"], tasso_tecnico: 0, tavola: "A62 indifferenziata", rivalutazione: "Gestione separata, minimo trattenuto 0,8%", spese_conversione: 1.25, spese_erogazione: 1.25 },
  dpi_data: "2025-03-27",
};
const COMP = Object.fromEntries(fondo.comparti.map((c) => [c.id, c]));

// ------------------------------------------------------------ rendimenti mensili per comparto
const rend = {}; // rend[comp][key] = rendimento netto del mese
const shock = { "2025-04": -0.035, "2026-03": -0.018, "2025-11": 0.02 };
for (const c of fondo.comparti) {
  rend[c.id] = {};
  for (const m of MESI) {
    let r = c.mu + c.sd * gauss();
    if (shock[m.key]) r += shock[m.key] * (c.sd / 0.012);
    if (c.id === "C1") r = Math.max(r, -0.006);
    rend[c.id][m.key] = r;
  }
}
const quota = {}; // valore quota fine mese
for (const c of fondo.comparti) {
  let q = c.quota0; quota[c.id] = { "2024-12": q };
  for (const m of MESI) { q = q * (1 + rend[c.id][m.key]); quota[c.id][m.key] = r3(q); }
}

// ------------------------------------------------------------ popolazione
const PROV = [["RM", 18], ["MI", 15], ["TO", 9], ["NA", 8], ["BO", 6], ["FI", 5], ["BA", 5], ["VE", 4], ["GE", 4], ["PA", 4], ["BS", 4], ["VR", 3], ["PD", 3], ["CT", 3], ["AN", 2], ["PG", 2], ["CA", 2], ["TN", 2]];
const AZIENDE = 140;
let prog = 0;
const nuovoId = () => String(ALBO) + pad(++prog, 11);
const iscritti = [];
function nuovoIscritto(adesione, inizialePos) {
  const fam = rnd() < 0.05;
  const nascita = fam ? 1998 + Math.floor(rnd() * 22) : 1957 + Math.floor(rnd() * 47);
  const comparto = wpick([["C1", 22], ["C2", 58], ["C3", 20]]);
  const ral = fam ? 0 : Math.max(16000, 24000 + 9000 * gauss() + (2025 - nascita - 25) * 350);
  return {
    id: nuovoId(), sesso: rnd() < 0.37 ? "F" : "M", nascita, prov: wpick(PROV),
    cond: fam ? 8 : rnd() < 0.015 ? 2 : 1, tipo_ade: fam ? 1 : 2,
    azienda: fam ? null : 1 + Math.floor(rnd() * AZIENDE),
    adesione, comparti: [{ dal: adesione, comparto }],
    ral: Math.round(ral), tfr_quota: fam ? 0 : rnd() < 0.82 ? 1 : rnd() < 0.5 ? 0.4 : 0,
    pos0: inizialePos, uscita: null, eventi: [], anni: {}, nv: {},
  };
}
// stock al 31/12/2024
for (let i = 0; i < 2260; i++) {
  const yy = 1998 + Math.floor(Math.pow(rnd(), 0.8) * 27);
  const ad = ymd(Math.min(yy, 2024), 1 + Math.floor(rnd() * 12), 1);
  const anz = 2025 - Number(ad.slice(0, 4));
  const pos = r2(Math.max(150, anz * 1900 * (0.5 + rnd()) * (1 + 0.04 * anz)));
  iscritti.push(nuovoIscritto(ad, pos));
}
// pensionati in essere (rendita erogata tramite convenzione)
const pensionati = [];
for (let i = 0; i < 28; i++) {
  pensionati.push({ id: "P" + String(ALBO) + pad(i + 1, 10), sesso: rnd() < 0.3 ? "F" : "M", nascita: 1945 + Math.floor(rnd() * 15), tipo: rnd() < 0.85 ? 1 : 2, decorrenza: ymd(2012 + Math.floor(rnd() * 13), 1 + Math.floor(rnd() * 12), 1), rendita_annua: r2(900 + rnd() * 4200), stato: 1, rita: false });
}

const comparoAt = (isc, date) => { let c = isc.comparti[0].comparto; for (const s of isc.comparti) if (s.dal <= date) c = s.comparto; return c; };

// ------------------------------------------------------------ simulazione mensile
const serie = []; // per mese
const flussiQ = {}; // non serve: i flussi trimestrali si ricavano dagli eventi
const attivi = new Set(iscritti);
const pos = new Map(iscritti.map((s) => [s, s.pos0]));
const versaAnno = new Map(); // s -> {anno: bool}
const nonVersante = (s, y) => { const k = s.id + y; if (!versaAnno.has(k)) versaAnno.set(k, rnd() < (s.cond === 8 ? 0.35 : 0.055)); return versaAnno.get(k); };

for (const m of MESI) {
  const y = m.y;
  // nuovi iscritti
  const nNuovi = Math.round(11 + 4 * rnd() + (m.m === 1 || m.m === 9 ? 8 : 0));
  for (let i = 0; i < nNuovi; i++) {
    const s = nuovoIscritto(ymd(y, m.m, 1 + Math.floor(rnd() * 27)), 0);
    if (rnd() < 0.08) { const imp = r2(3000 + rnd() * 25000); s.eventi.push({ data: s.adesione, tipo: "trasf_in", importo: imp, da: wpick([[2, 5], [3, 3], [4, 2]]) }); pos.set(s, imp); }
    else pos.set(s, 0);
    iscritti.push(s); attivi.add(s);
  }
  const comp = Object.fromEntries(fondo.comparti.map((c) => [c.id, { contrib: 0, ca: 0, cd: 0, tfr: 0, gain: 0, trasf_in: 0, trasf_out: 0, riscatti: 0, anticip: 0, capitale: 0, rendita: 0, rita: 0, sw_in: 0, sw_out: 0 }]));
  for (const s of [...attivi]) {
    const c0 = comparoAt(s, m.fine);
    let p = pos.get(s);
    // rendimento
    const g = p * rend[c0][m.key];
    p += g; comp[c0].gain += g;
    // contributi
    if (!nonVersante(s, y) && s.cond !== 8) {
      const ca = (s.ral / 12) * 0.012, cd = (s.ral / 12) * 0.016, tfr = (s.ral / 12) * 0.0691 * s.tfr_quota;
      const k = 0.9 + 0.2 * rnd();
      const a = s.anni[y] || (s.anni[y] = { ca: 0, cd: 0, tfr: 0 });
      a.ca += ca * k; a.cd += cd * k; a.tfr += tfr * k; p += (ca + cd + tfr) * k;
      comp[c0].ca += ca * k; comp[c0].cd += cd * k; comp[c0].tfr += tfr * k; comp[c0].contrib += (ca + cd + tfr) * k;
    } else if (s.cond === 8 && !nonVersante(s, y) && m.m === 12) {
      const v = 300 + Math.round(rnd() * 12) * 100;
      const a = s.anni[y] || (s.anni[y] = { ca: 0, cd: 0, tfr: 0 });
      a.ca += v; p += v; comp[c0].ca += v; comp[c0].contrib += v;
    }
    // eventi
    const d = ymd(y, m.m, 5 + Math.floor(rnd() * 20));
    const age = y - s.nascita;
    const x = rnd();
    if (age >= 64 && x < 0.03) { // pensionamento
      const rendita = rnd() < 0.06;
      s.uscita = { data: d, causale: rendita ? "rendita" : "capitale", importo: r2(p), comparto: c0 };
      if (rendita) { comp[c0].rendita += p; pensionati.push({ id: "P" + s.id.slice(1), iscritto: s.id, sesso: s.sesso, nascita: s.nascita, tipo: 1, decorrenza: d, rendita_annua: r2(p / 22), stato: 1, rita: false }); }
      else comp[c0].capitale += p;
      p = 0; attivi.delete(s);
    } else if (x < 0.0022) { s.uscita = { data: d, causale: "trasf_out", importo: r2(p), comparto: c0, verso: wpick([[2, 4], [3, 3], [4, 3]]) }; comp[c0].trasf_out += p; p = 0; attivi.delete(s); }
    else if (x < 0.0042) { s.uscita = { data: d, causale: "riscatto_totale", importo: r2(p), comparto: c0 }; comp[c0].riscatti += p; p = 0; attivi.delete(s); }
    else if (x < 0.0046) { s.uscita = { data: d, causale: "decesso", importo: r2(p), comparto: c0 }; comp[c0].riscatti += p; p = 0; attivi.delete(s); }
    else if (x < 0.0072 && p > 3000) { const imp = r2(p * (0.25 + rnd() * 0.45)); s.eventi.push({ data: d, tipo: "anticipazione", importo: imp, comparto: c0, causale: wpick([[1, 60], [2, 25], [3, 15]]) }); comp[c0].anticip += imp; p -= imp; }
    else if (x < 0.0080 && p > 3000) { const imp = r2(p * 0.5); s.eventi.push({ data: d, tipo: "riscatto_parziale", importo: imp, comparto: c0 }); comp[c0].riscatti += imp; p -= imp; }
    else if (x < 0.0098 && p > 500) {
      const nuovo = pick(fondo.comparti.map((c) => c.id).filter((c) => c !== c0));
      s.comparti.push({ dal: d, comparto: nuovo }); s.eventi.push({ data: d, tipo: "switch", importo: r2(p), da: c0, a: nuovo });
      comp[c0].sw_out += p; comp[nuovo].sw_in += p;
    } else if (age >= 60 && x < 0.0104 && p > 8000 && !s.eventi.some((e) => e.tipo === "rita")) {
      const imp = r2(p * 0.08); s.eventi.push({ data: d, tipo: "rita", importo: imp, comparto: c0, residuo: r2(p - imp) }); comp[c0].rita += imp; p -= imp;
    }
    pos.set(s, p);
    if (m.m === 12) { const a = s.anni[y] || (s.anni[y] = { ca: 0, cd: 0, tfr: 0 }); a.pos = r2(p); a.comparto = comparoAt(s, m.fine); }
  }
  // usciti nell'anno: posizione finale 0
  for (const s of iscritti) if (m.m === 12 && s.uscita && s.uscita.data.startsWith(String(y))) { const a = s.anni[y] || (s.anni[y] = { ca: 0, cd: 0, tfr: 0 }); a.pos = 0; }
  // aggregati
  const rec = { mese: m.key, fine: m.fine, comparti: {} };
  for (const c of fondo.comparti) {
    const patr = [...attivi].filter((s) => comparoAt(s, m.fine) === c.id).reduce((t, s) => t + pos.get(s), 0);
    const o = comp[c.id];
    rec.comparti[c.id] = { patrimonio: r2(patr), quota: quota[c.id][m.key], rendimento: rend[c.id][m.key], contributi: r2(o.contrib), ca: r2(o.ca), cd: r2(o.cd), tfr: r2(o.tfr), gain: r2(o.gain), trasf_in: 0, trasf_out: r2(o.trasf_out), riscatti: r2(o.riscatti), anticipazioni: r2(o.anticip), capitale: r2(o.capitale), rendita: r2(o.rendita), rita: r2(o.rita), switch_in: r2(o.sw_in), switch_out: r2(o.sw_out), iscritti: [...attivi].filter((s) => comparoAt(s, m.fine) === c.id).length };
  }
  // trasferimenti in entrata del mese (nuovi iscritti con posizione trasferita)
  for (const s of iscritti) for (const e of s.eventi) if (e.tipo === "trasf_in" && e.data.slice(0, 7) === m.key) rec.comparti[comparoAt(s, e.data)].trasf_in = r2(rec.comparti[comparoAt(s, e.data)].trasf_in + e.importo);
  serie.push(rec);
}
// round annual figures
for (const s of iscritti) for (const y of Object.keys(s.anni)) { const a = s.anni[y]; a.ca = r2(a.ca); a.cd = r2(a.cd); a.tfr = r2(a.tfr); a.versante = a.ca + a.cd + a.tfr > 0; }
for (const s of iscritti) { delete s.ral; s.pos0 = r2(s.pos0); }

// ------------------------------------------------------------ portafoglio (depositario)
const TIPI = {
  GOV: { cat: 1, desc: "Titolo di Stato" }, CORP: { cat: 2, desc: "Titolo di debito quotato" }, EQ: { cat: 3, desc: "Titolo di capitale quotato" }, OICR: { cat: 4, desc: "Quote di OICR" },
};
const EMITTENTI_GOV = [["IT", "Buono del Tesoro Poliennale"], ["DE", "Bundesrepublik Deutschland"], ["FR", "République Française OAT"], ["ES", "Bonos del Estado"], ["NL", "Dutch State Loan"], ["BE", "Belgium OLO"]];
const SETTORI = ["Energia", "Finanza", "Industria", "Tecnologia", "Sanità", "Beni di consumo", "Utility", "Telecomunicazioni", "Materiali"];
const NOMI_EQ = ["Aurora", "Borealis", "Cobalto", "Delfi", "Eridano", "Fenice", "Granito", "Helios", "Iride", "Libra", "Meridiana", "Nettuno", "Orione", "Pegaso", "Quarzo", "Rubino", "Sirio", "Titano", "Urano", "Vega", "Zefiro", "Altair", "Calypso", "Draco", "Elettra", "Gemini", "Lyra", "Mira", "Polaris", "Rigel"];
const titoli = []; let tp = 0;
function nuovoTitolo(tipo, mandato) {
  tp++;
  const paese = tipo === "GOV" ? pick(EMITTENTI_GOV)[0] : wpick([["IT", 3], ["FR", 3], ["DE", 3], ["US", tipo === "EQ" ? 9 : 3], ["GB", 2], ["NL", 2], ["JP", tipo === "EQ" ? 3 : 0.1], ["CH", 1], ["LU", tipo === "OICR" ? 8 : 0.1], ["IE", tipo === "OICR" ? 8 : 0.1]]);
  const valuta = tipo === "GOV" ? "EUR" : paese === "US" ? "USD" : paese === "GB" ? "GBP" : paese === "JP" ? "JPY" : paese === "CH" ? "CHF" : "EUR";
  const nome = tipo === "GOV" ? EMITTENTI_GOV.find((e) => e[0] === paese)[1] : tipo === "OICR" ? `ETF Esempio ${pick(["MSCI World", "Euro Govt", "EM Equity", "Global Corp"])} ${tp}` : `${pick(NOMI_EQ)} ${pick(["S.p.A.", "AG", "SA", "Inc.", "plc", "NV"])}`;
  const scad = tipo === "GOV" || tipo === "CORP" ? ymd(2026 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 12), 15) : null;
  const t = {
    cod: "ZZ" + pad(tp, 9) + (tp % 10), // codice sintetico di 12 caratteri (prefisso ZZ: non è un ISIN reale)
    descrizione: tipo === "GOV" || tipo === "CORP" ? `${nome} ${(rnd() * 4 + 0.5).toFixed(2).replace(".", ",")}% ${scad ? scad.slice(0, 4) : ""}` : nome,
    tipo, cat: TIPI[tipo].cat, paese, valuta, quotato: tipo !== "OICR" || true,
    settore: tipo === "EQ" || tipo === "CORP" ? pick(SETTORI) : tipo === "GOV" ? "Amministrazioni pubbliche" : "Fondi di investimento",
    rating: tipo === "GOV" ? (paese === "IT" ? "BBB" : paese === "ES" ? "A" : "AA") : tipo === "CORP" ? pick(["AA", "A", "A", "BBB", "BBB", "BB"]) : null,
    scadenza: scad, prezzo0: tipo === "GOV" || tipo === "CORP" ? 92 + rnd() * 14 : 20 + rnd() * 180, vol: tipo === "EQ" ? 0.05 : tipo === "OICR" ? 0.035 : 0.01,
    oicr: tipo === "OICR" ? { ter: r2(0.07 + rnd() * 0.25), comm_inc: 0, look: { debito: r2(rnd() < 0.5 ? 0.85 : 0.05), capitale: 0 } } : null,
    mandato,
  };
  if (t.oicr) t.oicr.look.capitale = r2(1 - t.oicr.look.debito - 0.02);
  titoli.push(t); return t;
}
const MIX = { 2999010101: { GOV: [16, 0.78], CORP: [8, 0.12], EQ: [10, 0.1] }, 2999010201: { GOV: [22, 0.62], CORP: [20, 0.38] }, 2999010202: { EQ: [40, 0.9], OICR: [3, 0.1] }, 2999010301: { GOV: [10, 0.22], CORP: [6, 0.08], EQ: [36, 0.55], OICR: [4, 0.15] } };
const portaf = {}; // mandato -> [{t, w}]
for (const md of fondo.mandati) {
  portaf[md.cod] = [];
  for (const [tipo, [n, share]] of Object.entries(MIX[md.cod])) {
    const ws = Array.from({ length: n }, () => 0.3 + rnd());
    const tot = ws.reduce((a, b) => a + b, 0);
    for (const w of ws) portaf[md.cod].push({ t: nuovoTitolo(tipo, md.cod), w: (w / tot) * share });
  }
}
// prezzi trimestrali
const prezzi = {};
for (const t of titoli) { let p = t.prezzo0; prezzi[t.cod] = {}; for (const q of TRIM) { p = p * (1 + t.vol * gauss() + (t.tipo === "EQ" ? 0.015 : 0.002)); prezzi[t.cod][q] = r3(Math.max(p, 1)); } }

// ------------------------------------------------------------ contabilità trimestrale e portafoglio che quadra
const contab = { trimestri: {}, annuale: {} };
const posizioni = []; // {data, mandato, comparto, cod, quantita, prezzo, controvalore, acq, vend, acq_q, vend_q}
const derivati = [];
const posDerivati = [];
const ANOMALIE = [
  { tipo: "prezzo_depositario", data: "2026-09-30", mandato: 2999010301, delta: 12345.67, descr: "Prezzo non aggiornato su un titolo del mandato Delta: le consistenze del depositario non quadrano con la contabilità del comparto Dinamico" },
  { tipo: "reclamo_senza_area", data: "2026-06-30", descr: "Un reclamo del secondo trimestre 2026 è stato registrato senza area di attività" },
];
const qtyPrev = {};
for (const q of TRIM) {
  const mrec = serie.find((s) => s.fine === q);
  contab.trimestri[q] = {};
  for (const c of fondo.comparti) {
    const andp = mrec.comparti[c.id].patrimonio;
    const depositi = r2(andp * c.liq);
    const debitiPrev = r2(andp * (0.002 + rnd() * 0.002));
    const debitoImposta = r2(Math.max(0, andp * 0.0015 * (0.5 + rnd())));
    const gestAmm = { cassa: r2(8000 + rnd() * 20000), crediti: r2(3000 + rnd() * 8000), debiti: 0 };
    gestAmm.debiti = r2(gestAmm.cassa + gestAmm.crediti); // saldo gestione amministrativa nullo
    const garanzie = c.id === "C1" ? r2(andp * 0.0004) : 0;
    const titoliTot = r2((andp + debitiPrev + debitoImposta - depositi - garanzie) / 1.003);
    const ratei = r2(andp + debitiPrev + debitoImposta - depositi - garanzie - titoliTot);
    const per = {};
    for (const md of fondo.mandati.filter((x) => x.comparto === c.id)) {
      const tot = r2(titoliTot * md.quota);
      let acc = 0; const lst = portaf[md.cod];
      lst.forEach((h, i) => {
        const cv = i === lst.length - 1 ? r2(tot - acc) : r2(tot * h.w);
        acc = r2(acc + cv);
        const pz = prezzi[h.t.cod][q];
        const qty = r3(cv / (h.t.tipo === "GOV" || h.t.tipo === "CORP" ? pz / 100 : pz));
        const k = md.cod + h.t.cod;
        const prevQ = qtyPrev[k] ?? qty * (0.85 + rnd() * 0.2);
        const turn = qty * c.turnover * 0.25 * rnd();
        const acqQ = r3(Math.max(0, qty - prevQ) + turn), vendQ = r3(Math.max(0, prevQ - qty) + turn);
        const unit = h.t.tipo === "GOV" || h.t.tipo === "CORP" ? pz / 100 : pz;
        posizioni.push({ data: q, mandato: md.cod, comparto: c.id, cod: h.t.cod, quantita: qty, prezzo: pz, controvalore: cv, acq_q: acqQ, vend_q: vendQ, acq: r2(acqQ * unit), vend: r2(vendQ * unit) });
        qtyPrev[k] = qty;
      });
      per[md.cod] = tot;
    }
    const byCat = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const p of posizioni.filter((x) => x.data === q && x.comparto === c.id)) byCat[titoli.find((t) => t.cod === p.cod).cat] += p.controvalore;
    contab.trimestri[q][c.id] = {
      andp, depositi, garanzie, ratei, titoli: titoliTot, titoli_stato: r2(byCat[1]), titoli_debito: r2(byCat[2]), titoli_capitale: r2(byCat[3]), oicr: r2(byCat[4]),
      debiti_previdenziali: debitiPrev, debito_imposta: debitoImposta, gestione_amministrativa: gestAmm, per_mandato: per,
    };
  }
  // derivati: copertura valutaria USD su mandati azionari e future su Bund nel bilanciato
  for (const md of [2999010202, 2999010301]) {
    const espUsd = posizioni.filter((p) => p.data === q && p.mandato === md && titoli.find((t) => t.cod === p.cod).valuta === "USD").reduce((s, p) => s + p.controvalore, 0);
    let d = derivati.find((x) => x.mandato === md && x.tipo === "FX");
    if (!d) { d = { cod: "DZ" + md.toString().slice(-3) + "FWDUSD01", tipo: "FX", descrizione: "Forward EUR/USD (copertura)", finalita: 1, controparte: "Banca Controparte Esempio", cat_cparte: 1, valuta: "USD", mandato: md }; derivati.push(d); }
    posDerivati.push({ data: q, cod: d.cod, mandato: md, comparto: md === 2999010202 ? "C2" : "C3", nozionale: r2(-espUsd * 0.5), fair_value: r2(espUsd * 0.5 * 0.004 * gauss()), acquisti: 0, vendite: r2(espUsd * 0.5) });
  }
  let fb = derivati.find((x) => x.tipo === "FUT");
  if (!fb) { fb = { cod: "DZ002FUTBUND01", tipo: "FUT", descrizione: "Future Euro-Bund", finalita: 1, controparte: "Eurex (controparte centrale)", cat_cparte: 2, valuta: "EUR", mandato: 2999010201 }; derivati.push(fb); }
  const nz = r2(contab.trimestri[q].C2.titoli * 0.6 * (0.03 + 0.02 * rnd()));
  posDerivati.push({ data: q, cod: fb.cod, mandato: 2999010201, comparto: "C2", nozionale: nz, fair_value: r2(nz * 0.003 * gauss()), margini: r2(nz * 0.02), acquisti: nz, vendite: 0 });
}
// anomalia 1: prezzo non aggiornato su un titolo del depositario
{
  const a = ANOMALIE[0];
  const p = posizioni.find((x) => x.data === a.data && x.mandato === a.mandato && titoli.find((t) => t.cod === x.cod).tipo === "EQ");
  p.controvalore = r2(p.controvalore + a.delta); a.titolo = p.cod;
}

// conto economico e oneri annuali
for (const y of [2025, 2026]) {
  const ms = serie.filter((s) => s.mese.startsWith(String(y)));
  const prevRec = y === 2025 ? null : serie.find((s) => s.mese === "2025-12");
  contab.annuale[y] = { comparti: {}, oneri: {} };
  for (const c of fondo.comparti) {
    const sum = (k) => r2(ms.reduce((t, s) => t + s.comparti[c.id][k], 0));
    const patrIni = prevRec ? prevRec.comparti[c.id].patrimonio : r2(iscritti.filter((s) => s.pos0 > 0 && s.comparti[0].comparto === c.id && s.adesione < "2025-01-01").reduce((t, s) => t + s.pos0, 0));
    const patrFin = ms[11].comparti[c.id].patrimonio;
    const gainNet = sum("gain");
    const oneriGest = r2(((patrIni + patrFin) / 2) * (fondo.mandati.filter((m) => m.comparto === c.id).reduce((t, m) => t + m.comm_gest * m.quota, 0) / 100 + 0.00025));
    const imposta = r2(gainNet * 0.25);
    const saldoPrev = r2(patrFin - patrIni - gainNet);
    contab.annuale[y].comparti[c.id] = {
      patrimonio_inizio: patrIni, patrimonio_fine: patrFin,
      contributi: sum("contributi"), trasferimenti_in: sum("trasf_in"), switch_in: sum("switch_in"), switch_out: sum("switch_out"),
      trasferimenti_out: sum("trasf_out"), riscatti: sum("riscatti"), anticipazioni: sum("anticipazioni"), capitale: sum("capitale"), rendita: sum("rendita"), rita: sum("rita"),
      saldo_previdenziale: saldoPrev, risultato_finanziario: r2(gainNet + imposta + oneriGest), oneri_gestione: oneriGest, saldo_amministrativo: 0, imposta_sostitutiva: imposta,
      variazione_andp: r2(patrFin - patrIni),
      dividendi_interessi: r2((gainNet + imposta + oneriGest) * 0.35 + patrFin * 0.006),
    };
  }
  const nuovi = iscritti.filter((s) => s.adesione.startsWith(String(y))).length;
  const nAtt = iscritti.filter((s) => s.adesione <= `${y}-12-31` && (!s.uscita || s.uscita.data > `${y}-12-31`)).length;
  const prerog = iscritti.reduce((t, s) => t + s.eventi.filter((e) => e.data.startsWith(String(y)) && ["anticipazione", "riscatto_parziale", "rita"].includes(e.tipo)).length + (s.uscita && s.uscita.data.startsWith(String(y)) && ["trasf_out", "riscatto_totale"].includes(s.uscita.causale) ? 1 : 0), 0);
  contab.annuale[y].oneri = {
    spese_adesione: r2(nuovi * (fondo.spese.adesione + fondo.spese.adesione_az)),
    spese_annue: r2(nAtt * fondo.spese.annua_fissa),
    spese_prerogative: r2(prerog * 15),
    organi: r2(82000 + rnd() * 9000), personale: r2(214000 + rnd() * 15000), consulenze: r2(38000 + rnd() * 12000), sede: r2(29500 + rnd() * 3000), altri: r2(52000 + rnd() * 8000),
    coperti_parti_istitutive: r2(15000),
    personale_n: { dirigenti: 1, quadri: 2, altri: y === 2025 ? 3 : 4 },
  };
}

// ------------------------------------------------------------ reclami
const reclami = []; let rp = 0;
for (const q of TRIM) {
  const n = 3 + Math.floor(rnd() * 6);
  const qStart = (() => { const [y, m] = q.split("-").map(Number); return ymd(m === 3 ? y : y, m - 2, 1); })();
  for (let i = 0; i < n; i++) {
    const day = new Date(Date.parse(qStart) + rnd() * 85 * 864e5).toISOString().slice(0, 10);
    const trattabile = rnd() < 0.88;
    const chiusura = rnd() < 0.8 ? new Date(Date.parse(day) + (10 + rnd() * 60) * 864e5).toISOString().slice(0, 10) : null;
    reclami.push({ id: "RC" + pad(++rp, 5), data: day, trattabile, reclamante: trattabile ? wpick([[1, 80], [2, 6], [5, 5], [6, 5], [7, 4]]) : 8, area: wpick([[1, 6], [3, 35], [4, 20], [5, 18], [7, 8], [9, 8], [11, 5]]), chiusura, esito: chiusura ? (rnd() < 0.3 ? 1 : 2) : null, riaperto: rnd() < 0.04 });
  }
}
{ const r = reclami.filter((x) => x.data >= "2026-04-01" && x.data <= "2026-06-30" && x.trattabile)[1]; r.area = null; ANOMALIE[1].reclamo = r.id; }

// ------------------------------------------------------------ scrittura
const w = (name, obj) => { const txt = JSON.stringify(obj); writeFileSync(join(OUT, name), txt); console.log(name.padEnd(22), (txt.length / 1024).toFixed(0).padStart(6), "KB"); };
w("fondo.json", fondo);
w("iscritti.json", iscritti);
w("pensionati.json", pensionati);
w("serie_mensili.json", serie);
w("contabilita.json", contab);
w("portafoglio.json", { titoli: titoli.map(({ prezzo0, vol, mandato, ...t }) => t), posizioni, derivati, posizioni_derivati: posDerivati });
w("reclami.json", reclami);
w("anomalie.json", ANOMALIE);
console.log("iscritti totali:", iscritti.length, "attivi a fine 2026:", attivi.size, "pensionati:", pensionati.length);
