/* StatificIO - catalogo delle tavole COVIP e motore di calcolo.
 * Riferimento: Manuale delle segnalazioni statistiche e di vigilanza dei fondi pensione
 * (Circ. COVIP n. 250/2013, aggiornamento Circ. n. 5418 del 2 settembre 2026) e Modalità
 * tecnico-operative per la trasmissione dei dati (piattaforma INFOSTAT).
 * Codici voce, survey e struttura dei cubi seguono il Manuale; i codici di sottovoce e alcune
 * codifiche dei domini sono illustrativi e vanno allineati alle tavole di dominio ufficiali.
 * Funziona sia nel browser (window.StatMotore) sia in Node (globalThis.StatMotore). */
(function (root) {
"use strict";

// ------------------------------------------------------------------ domini
const DOM = {
  D0001: { 1: "Individuale", 2: "Collettiva" },
  D0006: { 1: "Fondi preesistenti", 2: "Fondi negoziali", 3: "Fondi aperti", 4: "PIP nuovi", 5: "PIP vecchi", 998: "Non applicabile" },
  D0009: { 1: "Lavoratori dipendenti", 2: "Lavoratori autonomi", 8: "Altri iscritti" },
  D0004: { 1: "Spese sanitarie", 2: "Acquisto o ristrutturazione prima casa", 3: "Ulteriori esigenze" },
  D0007: { 1: "Riscatto totale", 2: "Riscatto per decesso", 3: "Trasferimento ad altra forma", 4: "Prestazione in capitale", 5: "Trasformazione in rendita" },
  D0020: { 1: "Provvisoria", 2: "Definitiva" },
  D0022: { 1: "Diretta", 2: "Indiretta" },
  D0090: { 1: "Trattabili", 2: "Non trattabili" },
  D0091: { 1: "Iscritti", 2: "Aziende", 3: "Associazioni datoriali", 4: "Associazioni di consumatori", 5: "Organizzazioni sindacali", 6: "Patronati", 7: "Studi legali", 8: "Altri soggetti" },
  D0092: { 1: "Gestione delle risorse", 2: "Funzionamento degli organi", 3: "Gestione amministrativa: contribuzioni", 4: "Gestione amministrativa: prestazioni", 5: "Gestione amministrativa: trasferimenti e riscatti", 6: "Gestione amministrativa: anticipazioni", 7: "Gestione amministrativa: altro", 8: "Raccolta delle adesioni", 9: "Trasparenza", 10: "Prestazioni accessorie", 11: "Altro" },
  D0093: { 1: "Accolti", 2: "Respinti" },
  CAT_VAL_MOBIL: { 1: "Titoli di Stato", 2: "Titoli di debito quotati", 3: "Titoli di capitale quotati", 4: "Quote di OICR" },
  CAT_EMIT: { 1: "Amministrazioni pubbliche", 2: "Società non finanziarie", 3: "Società finanziarie", 4: "OICR" },
  STATO_ISCR: { 1: "Attivo versante", 2: "Attivo non versante", 3: "Uscito nell'anno" },
  TIPO_DERIV: { 1: "Forward su valute", 2: "Future su titoli di Stato" },
  FINALITA: { 1: "Copertura", 2: "Efficiente gestione" },
};
const DIMLAB = {
  COD_FONDO: "Fondo", COD_SEZIONE: "Sezione", COD_COMPARTO: "Comparto", COD_CL_QUOTA: "Classe quota", COD_MANDATO: "Mandato",
  COND_PROF: "Condizione professionale", TIPO_ADE: "Tipologia adesione", TIPO_FONDO: "Forma di provenienza/destinazione",
  CAUSALE_ANT: "Causale anticipazione", TIPO_PENS: "Tipologia pensione", TRATTAB: "Trattabilità", TIPO_RECLAMANTE: "Reclamante",
  AREA_RECLAMO: "Area di attività", ESITO: "Esito", VALUTA: "Valuta",
  COD_TITOLO: "Codice titolo", DESCR_TITOLO: "Descrizione", CAT_VAL_MOBIL: "Categoria", CAT_EMIT: "Emittente", PAESE_RES_EMITT: "Paese emittente",
  INDIC_QUOT: "Quotato", RATING: "Rating", DATA_SCAD: "Scadenza", SETT_ECO: "Settore", QUANTITA: "Quantità", CONTROVALORE: "Controvalore",
  COMM_GEST: "Comm. gestione %", COMM_INC: "Comm. incentivo %", COD_DERIVATO: "Codice derivato", TIPO_DERIV: "Tipo", FINALITA: "Finalità",
  CAT_CPARTE: "Cat. controparte", CONTROPARTE: "Controparte", NOZIONALE: "Nozionale", FAIR_VALUE: "Fair value",
  COD_ISCRITTO: "Codice iscritto", SESSO: "Sesso", ANNO_NASCITA: "Anno nascita", PROV_RES: "Provincia", STATO: "Stato",
  DATA_ADESIONE: "Adesione", CONTR_ADERENTE: "Contr. aderente", CONTR_DATORE: "Contr. datore", CONTR_TFR: "TFR", POSIZIONE: "Posizione",
  CAUSALE: "Causale", DATA_EVENTO: "Data", IMPORTO: "Importo", STATO_LIQ: "Liquidazione", COD_PENSIONATO: "Codice pensionato",
  DECORRENZA: "Decorrenza", RENDITA_ANNUA: "Rendita annua", CAMPO: "Informazione", VALORE: "Valore",
};
const DIMDOM = { COND_PROF: "D0009", TIPO_ADE: "D0001", TIPO_FONDO: "D0006", CAUSALE_ANT: "D0004", TIPO_PENS: "D0022", TRATTAB: "D0090", TIPO_RECLAMANTE: "D0091", AREA_RECLAMO: "D0092", ESITO: "D0093", CAT_VAL_MOBIL: "CAT_VAL_MOBIL", CAT_EMIT: "CAT_EMIT", STATO: "STATO_ISCR", TIPO_DERIV: "TIPO_DERIV", FINALITA: "FINALITA", CAUSALE: "D0007", STATO_LIQ: "D0020" };
// dimensioni con importi/valori numerici dentro le righe disaggregate: decimali virtuali
const NUMDEC = { QUANTITA: 3, CONTROVALORE: 2, COMM_GEST: 2, COMM_INC: 2, NOZIONALE: 2, FAIR_VALUE: 2, CONTR_ADERENTE: 2, CONTR_DATORE: 2, CONTR_TFR: 2, POSIZIONE: 2, IMPORTO: 2, RENDITA_ANNUA: 2 };

// ------------------------------------------------------------------ survey e tavole
const SURVEY = {
  AM: { nome: "Dati aggregati mensili", per: "M" }, AT: { nome: "Dati aggregati trimestrali", per: "T" }, AA: { nome: "Dati aggregati annuali", per: "A" },
  BL: { nome: "Dati annuali di bilancio", per: "A" }, DT: { nome: "Dati disaggregati trimestrali", per: "T" }, DA: { nome: "Dati disaggregati annuali", per: "A" },
  ST: { nome: "Informazioni strutturali", per: "A" },
};
const T = (id, survey, titolo, gruppo, extra = {}) => ({ id, survey, titolo, gruppo, applicabile: true, ...extra });
const CATALOGO = [
  T("I.1", "AM", "Variabili principali", "Dati aggregati"),
  T("I.2", "AT", "Movimentazione iscritti e gestione previdenziale", "Dati aggregati"),
  T("I.3", "AT", "Attività, passività e patrimonio", "Dati aggregati"),
  T("I.4", "AT", "Informazioni sulla gestione finanziaria", "Dati aggregati"),
  T("I.5", "AT", "Valuta e strumenti finanziari derivati", "Dati aggregati"),
  T("I.6", "AT", "OICR", "Dati aggregati"),
  T("I.7", "AT", "Trattazione reclami", "Dati aggregati"),
  T("I.9", "AA", "Informazioni sugli oneri", "Dati aggregati"),
  T("I.10", "AA", "Gestione immobiliare", "Dati aggregati", { applicabile: false, motivo: "Prevista solo per i fondi preesistenti (rilevazione AA1)" }),
  T("I.3B", "BL", "Attività, passività e patrimonio (bilancio)", "Dati di bilancio", { codice: "I.3" }),
  T("I.11", "BL", "Conto economico", "Dati di bilancio"),
  T("I.12", "BL", "Redditività dei fondi preesistenti", "Dati di bilancio", { applicabile: false, motivo: "Prevista solo per i fondi preesistenti (rilevazione BL1)" }),
  T("I.12.bis", "AA", "Redditività dei PIP", "Dati aggregati", { applicabile: false, motivo: "Prevista solo per i PIP (rilevazione AA5)" }),
  T("I.13", "BL", "Riserve tecniche", "Dati di bilancio"),
  T("I.14", "DT", "Titoli di debito, di capitale e OICR: anagrafica", "Dati disaggregati"),
  T("I.15", "DT", "Commissioni degli OICR", "Dati disaggregati"),
  T("I.16", "DT", "Titoli e OICR: acquisti, vendite e consistenze", "Dati disaggregati"),
  T("I.17", "DT", "Strumenti finanziari derivati: anagrafica", "Dati disaggregati"),
  T("I.18", "DT", "Strumenti finanziari derivati: acquisti, vendite e posizioni", "Dati disaggregati"),
  T("I.19", "DT", "Polizze: anagrafica", "Dati disaggregati"),
  T("I.20", "DT", "Polizze: oneri", "Dati disaggregati"),
  T("I.21", "DT", "Polizze: versamenti, rimborsi e consistenze", "Dati disaggregati"),
  T("I.22", "DT", "Immobili: anagrafica", "Dati disaggregati"),
  T("I.23", "DT", "Immobili: acquisti, vendite e consistenze", "Dati disaggregati"),
  T("I.24", "DT", "Partecipazioni in società immobiliari: anagrafica", "Dati disaggregati"),
  T("I.25", "DT", "Partecipazioni in società immobiliari: movimenti e consistenze", "Dati disaggregati"),
  T("I.26", "DA", "Singolo iscritto: anagrafica e situazione", "Dati disaggregati"),
  T("I.27", "DA", "Singolo iscritto: rapporto di partecipazione", "Dati disaggregati"),
  T("I.28", "DA", "Singolo iscritto: uscita", "Dati disaggregati"),
  T("I.29", "DA", "Singolo pensionato: anagrafica e rendita", "Dati disaggregati"),
  T("II.1", "ST", "Forma pensionistica: caratteristiche", "Informazioni strutturali"),
  T("II.2", "ST", "Spese di partecipazione", "Informazioni strutturali"),
  T("II.3", "ST", "Prestazioni assicurative accessorie", "Informazioni strutturali"),
  T("II.4", "ST", "Rendite", "Informazioni strutturali"),
  T("II.5", "ST", "Comparti: caratteristiche", "Informazioni strutturali"),
  T("II.6", "ST", "Comparti: documento sulla politica di investimento", "Informazioni strutturali"),
  T("II.7", "ST", "Comparti: gestione finanziaria e benchmark", "Informazioni strutturali"),
  T("II.8", "ST", "Mandati di gestione: caratteristiche", "Informazioni strutturali"),
  T("II.9", "ST", "Mandati di gestione: gestione finanziaria e benchmark", "Informazioni strutturali"),
];
CATALOGO.forEach((t) => { t.codice = t.codice || t.id; t.per = SURVEY[t.survey].per; });
const NON_DOVUTE_NOTE = "Le voci delle ex Tav. I.8 (pensioni in erogazione) e I.8.bis (iscritti non versanti) sono confluite nella Tav. I.2.";

// ------------------------------------------------------------------ date
const pad = (n, l = 2) => String(n).padStart(l, "0");
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
function dateContabili(per, anni) {
  const out = [];
  for (const y of anni) {
    if (per === "M") for (let m = 1; m <= 12; m++) out.push(`${y}-${pad(m)}-${lastDay(y, m)}`);
    else if (per === "T") for (const m of [3, 6, 9, 12]) out.push(`${y}-${pad(m)}-${lastDay(y, m)}`);
    else out.push(`${y}-12-31`);
  }
  return out;
}
function inizioPeriodo(per, d) {
  const y = +d.slice(0, 4), m = +d.slice(5, 7);
  if (per === "M") return `${y}-${pad(m)}-01`;
  if (per === "T") return `${y}-${pad(m - 2)}-01`;
  return `${y}-01-01`;
}
function etichettaData(per, d) {
  const y = d.slice(0, 4), m = +d.slice(5, 7);
  const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
  if (per === "M") return `${MESI[m - 1]} ${y}`;
  if (per === "T") return `T${m / 3} ${y}`;
  return `Anno ${y}`;
}
/** Scadenza di invio secondo il Manuale (fondo negoziale a contabilità per quote). */
function scadenza(survey, d) {
  const y = +d.slice(0, 4), m = +d.slice(5, 7);
  const nx = (yy, mm) => (mm > 12 ? [yy + 1, mm - 12] : [yy, mm]);
  if (survey === "AM") { const [a, b] = nx(y, m + 1); return `${a}-${pad(b)}-10`; }
  if (survey === "AT" || survey === "DT") { const [a, b] = nx(y, m + 1); return `${a}-${pad(b)}-${lastDay(a, b)}`; }
  if (survey === "AA" || survey === "ST") return `${y + 1}-01-31`;
  if (survey === "DA") return `${y + 1}-03-15`;
  if (survey === "BL") return `${y + 1}-05-30`; // 30 giorni dall'approvazione del bilancio (ipotesi: 30 aprile)
  return null;
}

// ------------------------------------------------------------------ motore
function creaMotore(D, opts = {}) {
  const F = D.fondo;
  const tipologia = F.tipologia;
  const surveyCode = (s) => s + tipologia;
  const COMP = Object.fromEntries(F.comparti.map((c) => [c.id, c]));
  const TIT = new Map(D.portafoglio.titoli.map((t) => [t.cod, t]));
  const DER = new Map(D.portafoglio.derivati.map((t) => [t.cod, t]));
  const SERIE = new Map(D.serie.map((s) => [s.fine, s]));
  const rett = () => opts.rettifiche ? opts.rettifiche() : {};
  const cache = new Map();

  const comparto = (s, date) => { let c = s.comparti[0].comparto; for (const x of s.comparti) if (x.dal <= date) c = x.comparto; return c; };
  const attivo = (s, date) => s.adesione <= date && (!s.uscita || s.uscita.data > date);
  const inP = (d, a, b) => d >= a && d <= b;
  const mesiTra = (a, b) => D.serie.filter((s) => s.fine >= a && s.fine <= b);
  const r2 = (x) => Math.round(x * 100) / 100;

  // raccoglitore di osservazioni aggregate: somma per chiave di dimensioni
  function Agg() {
    const voci = new Map();
    return {
      add(voce, desc, dec, unita, dims, v) {
        if (!voci.has(voce)) voci.set(voce, { voce, desc, dec, unita, obs: new Map() });
        const k = JSON.stringify(dims);
        const o = voci.get(voce).obs;
        o.set(k, { dims, v: (o.get(k)?.v || 0) + v });
      },
      out() {
        return [...voci.values()].map((x) => ({ voce: x.voce, desc: x.desc, dec: x.dec, unita: x.unita, obs: [...x.obs.values()].filter((o) => Math.round(o.v * 10 ** x.dec) !== 0) })).filter((x) => x.obs.length).sort((a, b) => a.voce.localeCompare(b.voce));
      },
    };
  }
  const FONDO = { COD_FONDO: F.cod_fondo };
  const SEZ = { ...FONDO, COD_SEZIONE: F.sezioni[0].cod };
  // come nell'esempio COVIP: le osservazioni di comparto riportano anche fondo e sezione
  const CMP = (id) => ({ ...SEZ, COD_COMPARTO: COMP[id].cod });
  const MND = (cod) => ({ ...CMP((F.mandati.find((m) => m.cod === +cod) || {}).comparto), COD_MANDATO: +cod });

  // reclami con eventuale rettifica
  const reclami = () => D.reclami.map((r) => (r.area == null && rett()["reclamo:" + r.id + ":area"] ? { ...r, area: 11, rettificato: true } : r));
  // posizioni del depositario con eventuale rettifica del prezzo
  const posizioni = (date) => D.portafoglio.posizioni.filter((p) => p.data === date).map((p) => {
    const a = D.anomalie.find((x) => x.tipo === "prezzo_depositario" && x.data === date && x.titolo === p.cod && x.mandato === p.mandato);
    if (a && rett()["depositario:" + date + ":" + p.cod]) return { ...p, controvalore: r2(p.controvalore - a.delta), rettificato: true };
    return p;
  });
  const unit = (t, pz) => (t.tipo === "GOV" || t.tipo === "CORP" ? pz / 100 : pz);

  // ---------------------------------------------------------------- calcolo per tavola
  const CALC = {
    "I.1"(d) {
      const A = Agg(); const s = SERIE.get(d);
      for (const x of D.iscritti) if (attivo(x, d)) {
        A.add("C0000102", "Iscritti a fine periodo per condizione professionale", 0, "n.", { ...FONDO, COND_PROF: x.cond }, 1);
        A.add("C0000104", "Iscritti a fine periodo per tipologia di adesione", 0, "n.", { ...FONDO, TIPO_ADE: x.tipo_ade }, 1);
      }
      for (const c of F.comparti) {
        const v = s.comparti[c.id];
        A.add("C0000300", "Contributi del periodo", 2, "€", CMP(c.id), v.contributi);
        A.add("C0000500", "Patrimonio a fine periodo", 2, "€", CMP(c.id), v.patrimonio);
        A.add("C0000700", "Valore unitario della quota", 3, "€", CMP(c.id), v.quota);
      }
      return A.out();
    },
    "I.2"(d) {
      const A = Agg(); const a = inizioPeriodo("T", d); const y = d.slice(0, 4);
      for (const x of D.iscritti) {
        if (attivo(x, d)) {
          A.add("C0002102", "Iscritti a fine periodo per condizione professionale", 0, "n.", { ...FONDO, COND_PROF: x.cond }, 1);
          A.add("C0002104", "Iscritti a fine periodo per tipologia di adesione", 0, "n.", { ...FONDO, TIPO_ADE: x.tipo_ade }, 1);
          A.add("C0004100", "Iscritti a fine periodo per sezione", 0, "n.", SEZ, 1);
          A.add("C0005900", "Iscritti a fine periodo per comparto", 0, "n.", CMP(comparto(x, d)), 1);
          if (!(x.anni[y] && x.anni[y].versante)) A.add("C0019600", "Iscritti non versanti", 0, "n.", { ...FONDO, COND_PROF: x.cond }, 1);
        }
        if (inP(x.adesione, a, d)) { A.add("C0002302", "Nuovi iscritti per condizione professionale", 0, "n.", { ...FONDO, COND_PROF: x.cond }, 1); A.add("C0002304", "Nuovi iscritti per tipologia di adesione", 0, "n.", { ...FONDO, TIPO_ADE: x.tipo_ade }, 1); }
        for (const e of x.eventi) if (inP(e.data, a, d)) {
          if (e.tipo === "trasf_in") { A.add("C0002500", "Trasferimenti in entrata: numero", 0, "n.", { ...FONDO, TIPO_FONDO: e.da }, 1); A.add("C0006500", "Trasferimenti in entrata: ammontare", 2, "€", CMP(comparto(x, e.data)), e.importo); }
          if (e.tipo === "anticipazione") { A.add("C0003100", "Anticipazioni: numero", 0, "n.", { ...FONDO, CAUSALE_ANT: e.causale }, 1); A.add("C0007100", "Anticipazioni: ammontare", 2, "€", CMP(e.comparto), e.importo); }
          if (e.tipo === "riscatto_parziale") { A.add("C0002904", "Riscatti parziali: numero", 0, "n.", FONDO, 1); A.add("C0006904", "Riscatti parziali: ammontare", 2, "€", CMP(e.comparto), e.importo); }
          if (e.tipo === "switch") { A.add("C0007300", "Switch in entrata: ammontare", 2, "€", CMP(e.a), e.importo); A.add("C0007500", "Switch in uscita: ammontare", 2, "€", CMP(e.da), e.importo); }
          if (e.tipo === "rita") A.add("C0028300", "R.I.T.A.: ammontare erogato", 2, "€", CMP(e.comparto), e.importo);
        }
        if (x.eventi.some((e) => e.tipo === "rita" && e.data <= d) && attivo(x, d)) A.add("C0028100", "R.I.T.A. in erogazione: numero", 0, "n.", FONDO, 1);
        const u = x.uscita;
        if (u && inP(u.data, a, d)) {
          if (u.causale === "trasf_out") { A.add("C0002700", "Trasferimenti in uscita: numero", 0, "n.", { ...FONDO, TIPO_FONDO: u.verso }, 1); A.add("C0006700", "Trasferimenti in uscita: ammontare", 2, "€", CMP(u.comparto), u.importo); }
          if (u.causale === "riscatto_totale") { A.add("C0002902", "Riscatti totali: numero", 0, "n.", FONDO, 1); A.add("C0006902", "Riscatti totali: ammontare", 2, "€", CMP(u.comparto), u.importo); }
          if (u.causale === "decesso") { A.add("C0002906", "Riscatti per decesso: numero", 0, "n.", FONDO, 1); A.add("C0006906", "Riscatti per decesso: ammontare", 2, "€", CMP(u.comparto), u.importo); }
          if (u.causale === "rendita") { A.add("C0003300", "Trasformazioni in rendita: numero", 0, "n.", FONDO, 1); A.add("C0007700", "Trasformazioni in rendita: ammontare", 2, "€", CMP(u.comparto), u.importo); }
          if (u.causale === "capitale") { A.add("C0003500", "Erogazioni in capitale: numero", 0, "n.", FONDO, 1); A.add("C0007900", "Erogazioni in capitale: ammontare", 2, "€", CMP(u.comparto), u.importo); }
        }
      }
      A.add("C0003900", "Bacino dei potenziali iscritti", 0, "n.", FONDO, F.bacino_potenziali);
      for (const s of mesiTra(a, d)) for (const c of F.comparti) {
        const v = s.comparti[c.id];
        A.add("C0006102", "Contributi: a carico dell'aderente", 2, "€", CMP(c.id), v.ca);
        A.add("C0006104", "Contributi: a carico del datore di lavoro", 2, "€", CMP(c.id), v.cd);
        A.add("C0006106", "Contributi: TFR", 2, "€", CMP(c.id), v.tfr);
      }
      for (const p of D.pensionati) if (p.decorrenza <= d) { A.add("C0018900", "Rendite in erogazione: numero", 0, "n.", { ...FONDO, TIPO_PENS: p.tipo }, 1); A.add("C0019100", "Rendite in erogazione: importo annuo", 2, "€", { ...FONDO, TIPO_PENS: p.tipo }, p.rendita_annua); }
      return A.out();
    },
    "I.3"(d) { return statoPatrimoniale(d); },
    "I.3B"(d) { return statoPatrimoniale(d); },
    "I.4"(d) {
      const A = Agg(); const a = inizioPeriodo("T", d); const ms = mesiTra(a, d);
      const pi = D.serie.findIndex((s) => s.fine >= a) - 1; const prev = pi >= 0 ? D.serie[pi] : null;
      for (const c of F.comparti) {
        const gain = ms.reduce((t, s) => t + s.comparti[c.id].gain, 0);
        const patr = ms[ms.length - 1].comparti[c.id].patrimonio;
        const comm = F.mandati.filter((m) => m.comparto === c.id).reduce((t, m) => t + m.comm_gest * m.quota, 0) / 100;
        const oneri = patr * comm / 4, dep = patr * 0.00025 / 4;
        const lordo = gain * 1.25 + oneri + dep;
        A.add("C0010100", "Interessi e dividendi", 2, "€", CMP(c.id), lordo * 0.35 + patr * 0.0015);
        A.add("C0010300", "Profitti e perdite da operazioni finanziarie", 2, "€", CMP(c.id), lordo * 0.65 - patr * 0.0015);
        A.add("C0010500", "Commissioni di gestione", 2, "€", CMP(c.id), -oneri);
        A.add("C0010700", "Commissioni del depositario", 2, "€", CMP(c.id), -dep);
        const q0 = prev ? prev.comparti[c.id].quota : c.quota0, q1 = ms[ms.length - 1].comparti[c.id].quota;
        const rp = (q1 / q0 - 1) * 100;
        A.add("C0012000", "Rendimento periodale del comparto (%)", 2, "%", CMP(c.id), rp);
        A.add("C0012100", "Rendimento periodale del benchmark (%)", 2, "%", CMP(c.id), rp + 0.12 + (c.cod % 7) * 0.03);
        A.add("C0012300", "Valore unitario della quota", 3, "€", CMP(c.id), q1);
        for (const m of F.mandati.filter((x) => x.comparto === c.id)) {
          const ris = patr * (1 - c.liq) * m.quota;
          A.add("C0012700", "Provvigioni di gestione del mandato", 2, "€", MND(m.cod), -(ris * m.comm_gest / 100 / 4));
          A.add("C0014700", "Rendimento del benchmark del mandato (%)", 2, "%", MND(m.cod), rp + 0.25 + (m.cod % 5) * 0.04);
          A.add("C0015300", "Risorse nette in gestione", 2, "€", MND(m.cod), ris);
          A.add("C0015500", "Performance del mandato (%)", 2, "%", MND(m.cod), rp + 0.3 + (m.cod % 3) * 0.05);
        }
      }
      return A.out();
    },
    "I.5"(d) {
      const A = Agg(); const pos = posizioni(d);
      for (const p of pos) {
        const t = TIT.get(p.cod);
        if (t.valuta !== "EUR") { A.add("C0016100", "Esposizione in valuta (lorda)", 2, "€", { ...CMP(p.comparto), VALUTA: t.valuta }, p.controvalore); A.add("C0016900", "Esposizione in valuta del mandato", 2, "€", { ...MND(p.mandato), VALUTA: t.valuta }, p.controvalore); }
      }
      for (const x of D.portafoglio.posizioni_derivati.filter((q) => q.data === d)) {
        const dv = DER.get(x.cod);
        if (dv.tipo === "FX") { A.add("C0016100", "Esposizione in valuta (lorda)", 2, "€", { ...CMP(x.comparto), VALUTA: dv.valuta }, x.nozionale); A.add("C0016900", "Esposizione in valuta del mandato", 2, "€", { ...MND(x.mandato), VALUTA: dv.valuta }, x.nozionale); }
        if (dv.tipo === "FUT") { A.add("C0016300", "Esposizione in titoli di debito tramite derivati", 2, "€", CMP(x.comparto), x.nozionale); A.add("C0017100", "Esposizione in titoli di debito tramite derivati (mandato)", 2, "€", MND(x.mandato), x.nozionale); A.add("C0016700", "Attività a fronte di contratti derivati", 2, "€", CMP(x.comparto), x.margini || 0); }
      }
      return A.out();
    },
    "I.6"(d) {
      const A = Agg();
      for (const p of posizioni(d)) {
        const t = TIT.get(p.cod); if (t.tipo !== "OICR") continue;
        A.add("C0017700", "Titoli di debito sottostanti gli OICR", 2, "€", CMP(p.comparto), p.controvalore * t.oicr.look.debito);
        A.add("C0017900", "Titoli di capitale sottostanti gli OICR", 2, "€", CMP(p.comparto), p.controvalore * t.oicr.look.capitale);
        A.add("C0027100", "Depositi sottostanti gli OICR", 2, "€", CMP(p.comparto), p.controvalore * 0.02);
        if (t.valuta !== "EUR") A.add("C0018100", "Valuta sottostante gli OICR", 2, "€", { ...CMP(p.comparto), VALUTA: t.valuta }, p.controvalore);
        A.add("C0018300", "Titoli di debito sottostanti gli OICR (mandato)", 2, "€", MND(p.mandato), p.controvalore * t.oicr.look.debito);
        A.add("C0018500", "Titoli di capitale sottostanti gli OICR (mandato)", 2, "€", MND(p.mandato), p.controvalore * t.oicr.look.capitale);
      }
      return A.out();
    },
    "I.7"(d) {
      const A = Agg(); const a = inizioPeriodo("T", d);
      for (const r of reclami()) {
        if (inP(r.data, a, d)) {
          A.add("C0025100", "Reclami pervenuti nel periodo", 0, "n.", { ...FONDO, TRATTAB: r.trattabile ? 1 : 2 }, 1);
          if (r.trattabile) {
            A.add("C0025300", "Reclami trattabili per tipologia di reclamante", 0, "n.", { ...FONDO, TIPO_RECLAMANTE: r.reclamante }, 1);
            A.add("C0025500", "Reclami trattabili per area di attività", 0, "n.", { ...FONDO, AREA_RECLAMO: r.area ?? "" }, 1);
          }
          if (r.riaperto) A.add("C0025700", "Reclami già evasi e riaperti", 0, "n.", FONDO, 1);
        }
        if (r.chiusura && inP(r.chiusura, a, d)) A.add("C0025900", "Reclami evasi nel periodo", 0, "n.", { ...FONDO, ESITO: r.esito }, 1);
        if (r.data <= d && (!r.chiusura || r.chiusura > d)) A.add("C0026100", "Reclami in istruttoria a fine periodo", 0, "n.", FONDO, 1);
      }
      return A.out();
    },
    "I.9"(d) {
      const A = Agg(); const o = D.contab.annuale[d.slice(0, 4)].oneri;
      A.add("C0019700", "Spese di adesione a carico degli aderenti", 2, "€", FONDO, o.spese_adesione);
      A.add("C0019900", "Spese annue a carico degli aderenti", 2, "€", FONDO, o.spese_annue);
      A.add("C0020100", "Spese per l'esercizio di prerogative individuali", 2, "€", FONDO, o.spese_prerogative);
      A.add("C0020302", "Oneri di gestione amministrativa: organi", 2, "€", FONDO, o.organi);
      A.add("C0020304", "Oneri di gestione amministrativa: personale", 2, "€", FONDO, o.personale);
      A.add("C0020306", "Oneri di gestione amministrativa: consulenze", 2, "€", FONDO, o.consulenze);
      A.add("C0020308", "Oneri di gestione amministrativa: sede", 2, "€", FONDO, o.sede);
      A.add("C0020310", "Oneri di gestione amministrativa: altri", 2, "€", FONDO, o.altri);
      A.add("C0020500", "Oneri coperti dalle parti istitutive", 2, "€", FONDO, o.coperti_parti_istitutive);
      A.add("C0020602", "Personale: dirigenti", 0, "n.", FONDO, o.personale_n.dirigenti);
      A.add("C0020604", "Personale: funzionari e quadri", 0, "n.", FONDO, o.personale_n.quadri);
      A.add("C0020606", "Personale: restante personale", 0, "n.", FONDO, o.personale_n.altri);
      return A.out();
    },
    "I.11"(d) {
      const A = Agg(); const an = D.contab.annuale[d.slice(0, 4)].comparti;
      for (const c of F.comparti) {
        const x = an[c.id];
        A.add("C0021100", "Saldo della gestione previdenziale", 2, "€", CMP(c.id), x.saldo_previdenziale);
        A.add("C0021300", "Risultato della gestione finanziaria", 2, "€", CMP(c.id), x.risultato_finanziario);
        A.add("C0021500", "Oneri di gestione", 2, "€", CMP(c.id), -x.oneri_gestione);
        A.add("C0021700", "Saldo della gestione amministrativa", 2, "€", CMP(c.id), x.saldo_amministrativo);
        A.add("C0021900", "Imposta sostitutiva", 2, "€", CMP(c.id), -x.imposta_sostitutiva);
        A.add("C0022100", "Variazione dell'attivo netto destinato alle prestazioni", 2, "€", CMP(c.id), x.variazione_andp);
      }
      return A.out();
    },
    "I.13"() { return []; },
    "I.14"(d) {
      const rows = new Map();
      for (const p of posizioni(d)) {
        const t = TIT.get(p.cod); if (rows.has(t.cod)) continue;
        rows.set(t.cod, { COD_TITOLO: t.cod, DESCR_TITOLO: t.descrizione, CAT_VAL_MOBIL: t.cat, CAT_EMIT: t.tipo === "GOV" ? 1 : t.tipo === "OICR" ? 4 : t.settore === "Finanza" ? 3 : 2, PAESE_RES_EMITT: t.paese, VALUTA: t.valuta, INDIC_QUOT: 1, RATING: t.rating || "", DATA_SCAD: t.scadenza ? t.scadenza.replace(/-/g, "") : "", SETT_ECO: t.settore });
      }
      const all = [...rows.values()];
      return [
        { voce: "R1000001", desc: "Anagrafica titoli di debito e di capitale", righe: all.filter((r) => r.CAT_VAL_MOBIL !== 4) },
        { voce: "R1000002", desc: "Anagrafica quote di OICR", righe: all.filter((r) => r.CAT_VAL_MOBIL === 4) },
      ].filter((x) => x.righe.length);
    },
    "I.15"(d) {
      const seen = new Set(); const righe = [];
      for (const p of posizioni(d)) { const t = TIT.get(p.cod); if (t.tipo !== "OICR" || seen.has(t.cod)) continue; seen.add(t.cod); righe.push({ COD_TITOLO: t.cod, COMM_GEST: t.oicr.ter, COMM_INC: t.oicr.comm_inc }); }
      return righe.length ? [{ voce: "R1000010", desc: "Commissioni degli OICR", righe }] : [];
    },
    "I.16"(d) {
      const acq = [], ven = [], cons = [];
      for (const p of posizioni(d)) {
        const base = { ...MND(p.mandato), COD_TITOLO: p.cod };
        if (p.acq_q > 0) acq.push({ ...base, QUANTITA: p.acq_q, CONTROVALORE: p.acq });
        if (p.vend_q > 0) ven.push({ ...base, QUANTITA: p.vend_q, CONTROVALORE: p.vend });
        cons.push({ ...base, QUANTITA: p.quantita, CONTROVALORE: p.controvalore, _prezzo: p.prezzo, _rett: p.rettificato });
      }
      return [{ voce: "R1000020", desc: "Acquisti del periodo", righe: acq }, { voce: "R1000021", desc: "Vendite del periodo", righe: ven }, { voce: "R1000022", desc: "Consistenze di fine periodo", righe: cons }].filter((x) => x.righe.length);
    },
    "I.17"(d) {
      const ids = new Set(D.portafoglio.posizioni_derivati.filter((x) => x.data === d).map((x) => x.cod));
      const righe = [...ids].map((c) => { const x = DER.get(c); return { COD_DERIVATO: x.cod, DESCR_TITOLO: x.descrizione, TIPO_DERIV: x.tipo === "FX" ? 1 : 2, FINALITA: x.finalita, CAT_CPARTE: x.cat_cparte, CONTROPARTE: x.controparte, VALUTA: x.valuta }; });
      return righe.length ? [{ voce: "R1000030", desc: "Anagrafica strumenti derivati", righe }] : [];
    },
    "I.18"(d) {
      const acq = [], ven = [], pos = [];
      for (const x of D.portafoglio.posizioni_derivati.filter((q) => q.data === d)) {
        const base = { ...MND(x.mandato), COD_DERIVATO: x.cod };
        if (x.acquisti) acq.push({ ...base, NOZIONALE: x.acquisti });
        if (x.vendite) ven.push({ ...base, NOZIONALE: x.vendite });
        pos.push({ ...base, NOZIONALE: x.nozionale, FAIR_VALUE: x.fair_value });
      }
      return [{ voce: "R1000040", desc: "Acquisti del periodo", righe: acq }, { voce: "R1000041", desc: "Vendite del periodo", righe: ven }, { voce: "R1000042", desc: "Posizioni di fine periodo", righe: pos }].filter((x) => x.righe.length);
    },
    "I.19"() { return []; }, "I.20"() { return []; }, "I.21"() { return []; }, "I.22"() { return []; }, "I.23"() { return []; }, "I.24"() { return []; }, "I.25"() { return []; },
    "I.26"(d) {
      const y = d.slice(0, 4); const ana = [], sit = [];
      for (const x of D.iscritti) {
        if (x.adesione > d || (x.uscita && x.uscita.data < `${y}-01-01`)) continue;
        ana.push({ ...FONDO, COD_ISCRITTO: x.id, SESSO: x.sesso, ANNO_NASCITA: x.nascita, PROV_RES: x.prov, COND_PROF: x.cond });
        sit.push({ ...FONDO, COD_ISCRITTO: x.id, STATO: x.uscita && x.uscita.data <= d ? 3 : x.anni[y] && x.anni[y].versante ? 1 : 2 });
      }
      return [{ voce: "R1000110", desc: "Anagrafica dell'iscritto", righe: ana }, { voce: "R1000111", desc: "Situazione a fine anno", righe: sit }];
    },
    "I.27"(d) {
      const y = d.slice(0, 4); const rap = [], ant = [], rita = [];
      for (const x of D.iscritti) {
        if (x.adesione > d || (x.uscita && x.uscita.data < `${y}-01-01`)) continue;
        const a = x.anni[y] || { ca: 0, cd: 0, tfr: 0, pos: 0 };
        rap.push({ ...CMP(comparto(x, d)), COD_ISCRITTO: x.id, TIPO_ADE: x.tipo_ade, DATA_ADESIONE: x.adesione.replace(/-/g, ""), CONTR_ADERENTE: a.ca, CONTR_DATORE: a.cd, CONTR_TFR: a.tfr, POSIZIONE: a.pos || 0 });
        for (const e of x.eventi) if (e.data.startsWith(y)) {
          if (e.tipo === "anticipazione") ant.push({ COD_ISCRITTO: x.id, CAUSALE_ANT: e.causale, DATA_EVENTO: e.data.replace(/-/g, ""), IMPORTO: e.importo });
          if (e.tipo === "rita") rita.push({ COD_ISCRITTO: x.id, DATA_EVENTO: e.data.replace(/-/g, ""), IMPORTO: e.importo });
        }
      }
      return [{ voce: "R1000120", desc: "Rapporto di partecipazione (fase di accumulo)", righe: rap }, { voce: "R1000125", desc: "Anticipazioni dell'anno", righe: ant }, { voce: "R1000129", desc: "R.I.T.A. dell'anno", righe: rita }].filter((x) => x.righe.length);
    },
    "I.28"(d) {
      const y = d.slice(0, 4); const righe = [];
      const CAUS = { riscatto_totale: 1, decesso: 2, trasf_out: 3, capitale: 4, rendita: 5 };
      for (const x of D.iscritti) if (x.uscita && x.uscita.data.startsWith(y)) righe.push({ ...FONDO, COD_ISCRITTO: x.id, CAUSALE: CAUS[x.uscita.causale], DATA_EVENTO: x.uscita.data.replace(/-/g, ""), IMPORTO: x.uscita.importo, STATO_LIQ: 2, TIPO_FONDO: x.uscita.verso || 998 });
      return righe.length ? [{ voce: "R1000140", desc: "Uscite dell'anno", righe }] : [];
    },
    "I.29"(d) {
      const righe = D.pensionati.filter((p) => p.decorrenza <= d).map((p) => ({ ...FONDO, COD_PENSIONATO: p.id, SESSO: p.sesso, ANNO_NASCITA: p.nascita, TIPO_PENS: p.tipo, DECORRENZA: p.decorrenza.replace(/-/g, ""), RENDITA_ANNUA: p.rendita_annua }));
      return righe.length ? [{ voce: "R1000150", desc: "Singolo pensionato: anagrafica e rendita", righe }] : [];
    },
  };
  // Titolo II: righe "informazione / valore"
  const st = (voce, desc, coppie, extra = {}) => ({ voce, desc, righe: coppie.filter((c) => c[1] !== null && c[1] !== undefined && c[1] !== "").map(([k, v]) => ({ ...extra, CAMPO: k, VALORE: String(v) })) });
  Object.assign(CALC, {
    "II.1"() { return [st("R2000001", "Forma pensionistica", [["Numero albo COVIP", F.albo], ["Denominazione", F.denominazione], ["Codice fiscale", F.codice_fiscale], ["LEI", F.lei], ["Tipologia", F.tipologia_desc], ["Forma giuridica", F.forma_giuridica], ["Sede", F.indirizzo], ["PEC", F.pec], ["Sito internet", F.sito], ["Depositario", F.depositario.denominazione], ["LEI depositario", F.depositario.lei], ["Service amministrativo", F.service_amministrativo]], FONDO)]; },
    "II.2"() { const s = F.spese; return [st("R2000010", "Spese di partecipazione", [["Spese di adesione a carico dell'aderente (€)", s.adesione], ["Spese di adesione a carico dell'azienda (€)", s.adesione_az], ["Spesa annua fissa (€)", s.annua_fissa], ["Spesa in % del patrimonio", s.perc_patrimonio], ["Anticipazione (€)", s.anticipazione], ["Trasferimento (€)", s.trasferimento], ["Riscatto (€)", s.riscatto], ["Riallocazione tra comparti (€)", s.switch], ["R.I.T.A. (€)", s.rita]], FONDO)]; },
    "II.3"() { return [st("R2000020", "Prestazioni accessorie", [["Prestazioni accessorie previste", F.prestazioni_accessorie.presenti ? "Sì" : "No"], ["Note", F.prestazioni_accessorie.nota]], FONDO)]; },
    "II.4"() { const r = F.rendite; return [st("R2000030", "Rendite", [["Impresa convenzionata", r.convenzione], ["Tipologie di rendita", r.tipi.join("; ")], ["Tasso tecnico (%)", r.tasso_tecnico], ["Tavola demografica", r.tavola], ["Rivalutazione", r.rivalutazione], ["Spese alla conversione (%)", r.spese_conversione], ["Spese durante l'erogazione (%)", r.spese_erogazione]], FONDO)]; },
    "II.5"() { return [{ voce: "R2000040", desc: "Comparti", righe: F.comparti.flatMap((c) => [["Denominazione", c.nome], ["Categoria", c.categoria], ["Garanzia di risultato", c.garanzia || "Nessuna"], ["Valorizzazione della quota", "Mensile"], ["Classi di quota", "Unica"]].map(([k, v]) => ({ ...CMP(c.id), CAMPO: k, VALORE: String(v) }))) }]; },
    "II.6"() { return [{ voce: "R2000050", desc: "Documento sulla politica di investimento", righe: F.comparti.flatMap((c) => [["Data del documento", F.dpi_data], ["Orizzonte temporale", c.orizzonte], ["Rendimento medio annuo atteso (%)", c.rend_atteso], ["Variabilità del rendimento (%)", c.var_rend], ["Probabilità di rendimento inferiore al TFR (%)", c.prob_sotto], ["Duration media (anni)", c.duration], ["Limite massimo azionario (%)", c.max_az]].map(([k, v]) => ({ ...CMP(c.id), CAMPO: k, VALORE: String(v) }))) }]; },
    "II.7"() { return [{ voce: "R2000060", desc: "Gestione finanziaria e benchmark del comparto", righe: F.comparti.flatMap((c) => [["Stile di gestione", "Indiretta tramite mandati"], ["Turnover di portafoglio", c.turnover], ...c.benchmark.map((b, i) => [`Benchmark ${i + 1}`, `${b[0]} · Bloomberg ${b[1]} · Datastream ${b[2]} · peso ${b[3]}%`])].map(([k, v]) => ({ ...CMP(c.id), CAMPO: k, VALORE: String(v) }))) }]; },
    "II.8"() { return [{ voce: "R2000070", desc: "Mandati di gestione", righe: F.mandati.flatMap((m) => [["Gestore", m.gestore], ["LEI del gestore", m.lei], ["Data di stipula/decorrenza", m.inizio], ["Scadenza della convenzione", m.fine], ["Commissione di gestione (%)", m.comm_gest], ["Commissione di incentivo (% dell'extra-rendimento)", m.comm_inc], ["Garanzia di risultato", m.garanzia ? "Sì" : "No"]].map(([k, v]) => ({ ...MND(m.cod), CAMPO: k, VALORE: String(v) }))) }]; },
    "II.9"() { return [{ voce: "R2000080", desc: "Gestione finanziaria e benchmark del mandato", righe: F.mandati.flatMap((m) => [["Tipologia di mandato", m.tipo], ["Stile di gestione", m.stile], ["Quota del comparto affidata (%)", Math.round(m.quota * 100)], ["Comparto", COMP[m.comparto].nome]].map(([k, v]) => ({ ...MND(m.cod), CAMPO: k, VALORE: String(v) }))) }]; },
  });

  function statoPatrimoniale(d) {
    const A = Agg(); const q = D.contab.trimestri[d];
    for (const c of F.comparti) {
      const x = q[c.id]; const k = CMP(c.id);
      A.add("C0008102", "Gestione finanziaria: depositi", 2, "€", k, x.depositi);
      A.add("C0008104", "Gestione finanziaria: titoli di Stato", 2, "€", k, x.titoli_stato);
      A.add("C0008106", "Gestione finanziaria: titoli di debito quotati", 2, "€", k, x.titoli_debito);
      A.add("C0008108", "Gestione finanziaria: titoli di capitale quotati", 2, "€", k, x.titoli_capitale);
      A.add("C0008110", "Gestione finanziaria: quote di OICR", 2, "€", k, x.oicr);
      A.add("C0008112", "Gestione finanziaria: ratei e risconti attivi", 2, "€", k, x.ratei);
      A.add("C0008502", "Gestione amministrativa: cassa e depositi", 2, "€", k, x.gestione_amministrativa.cassa);
      A.add("C0008504", "Gestione amministrativa: crediti", 2, "€", k, x.gestione_amministrativa.crediti);
      A.add("C0008506", "Gestione amministrativa: debiti", 2, "€", k, -x.gestione_amministrativa.debiti);
      A.add("C0008902", "Altre passività: debiti della gestione previdenziale", 2, "€", k, -x.debiti_previdenziali);
      A.add("C0008904", "Altre passività: debito per imposta sostitutiva", 2, "€", k, -x.debito_imposta);
      A.add("C0009700", "Garanzie di risultato maturate", 2, "€", k, x.garanzie);
      A.add("C0009100", "Patrimonio (attivo netto destinato alle prestazioni)", 2, "€", k, x.andp);
      for (const [m, v] of Object.entries(x.per_mandato)) A.add("C0009902", "Gestione finanziaria del mandato: titoli", 2, "€", MND(m), v);
    }
    return A.out();
  }

  // ---------------------------------------------------------------- controlli
  const somma = (cubi, voce, filtro = () => true) => { const c = cubi.find((x) => x.voce === voce); return c ? c.obs.filter((o) => filtro(o.dims)).reduce((t, o) => t + o.v, 0) : 0; };
  const eur = (x) => (Math.round(x * 100) / 100).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ok = (testo) => ({ livello: "ok", testo });
  const avv = (testo, extra) => ({ livello: "avviso", testo, ...extra });
  const err = (testo, extra) => ({ livello: "errore", testo, ...extra });
  const quadra = (a, b, toll, okT, koT, extra, lv = avv) => (Math.abs(a - b) <= toll ? ok(okT) : lv(`${koT}: ${eur(a)} contro ${eur(b)} (differenza ${eur(a - b)})`, extra));

  function controlliFormali(tav, cubi) {
    const out = [];
    if (!cubi.length) { out.push(ok("Nessun dato da segnalare: la tavola non concorre al file oppure, se l'intera rilevazione è vuota, si segnala con la voce SV000000")); return out; }
    let nObs = 0, domKo = [], dup = 0;
    for (const c of cubi) {
      const lst = c.obs || c.righe;
      nObs += lst.length;
      const seen = new Set();
      for (const o of lst) {
        const dims = o.dims || o;
        const k = JSON.stringify(Object.fromEntries(Object.entries(dims).filter(([kk]) => !NUMDEC[kk] && !kk.startsWith("_"))));
        if (seen.has(k) && c.obs) dup++; seen.add(k);
        for (const [n, v] of Object.entries(dims)) {
          const dm = DIMDOM[n];
          if (dm && !(DOM[dm] && DOM[dm][v] !== undefined)) domKo.push(`${c.voce} · ${DIMLAB[n] || n} = "${v}"`);
        }
      }
    }
    out.push(ok(`Struttura dei cubi conforme: ${cubi.length} voci, ${nObs.toLocaleString("it-IT")} osservazioni con ENTE_SEGN, VOCESOTVOCE e DATA_CONTABILE`));
    out.push(dup ? err(`${dup} osservazioni duplicate per la stessa combinazione di variabili`) : ok("Nessuna osservazione duplicata"));
    if (domKo.length) {
      const fixes = tav === "I.7" ? reclami().filter((r) => r.area == null).map((r) => ({ id: "reclamo:" + r.id + ":area", label: `Assegna al reclamo ${r.id} l'area 011 · Altro` })) : [];
      out.push(err(`Valori fuori dominio: ${domKo.slice(0, 4).join("; ")}${domKo.length > 4 ? "…" : ""}`, fixes.length ? { fix: fixes[0] } : {}));
    } else out.push(ok("Tutte le variabili di classificazione rientrano nelle tavole di dominio"));
    return out;
  }

  function controlliSpecifici(tav, d, cubi) {
    const out = [];
    const y = d.slice(0, 4);
    if (tav === "I.1") {
      const s = SERIE.get(d);
      const tot = somma(cubi, "C0000102"); const perComp = F.comparti.reduce((t, c) => t + s.comparti[c.id].iscritti, 0);
      out.push(quadra(tot, perComp, 0, "Iscritti a fine periodo coerenti con le posizioni per comparto", "Iscritti non coerenti con le posizioni per comparto"));
      const prev = D.serie[D.serie.indexOf(s) - 1];
      for (const c of F.comparti) {
        const q0 = prev ? prev.comparti[c.id].quota : c.quota0, q1 = s.comparti[c.id].quota;
        const v = (q1 / q0 - 1) * 100;
        out.push(Math.abs(v) > 6 ? avv(`Variazione del valore quota del comparto ${c.nome} pari a ${v.toFixed(2).replace(".", ",")}% nel mese: verificare`) : ok(`Variazione mensile della quota ${c.nome}: ${v.toFixed(2).replace(".", ",")}%`));
      }
    }
    if (tav === "I.2") {
      const i1 = CALC["I.1"](d);
      out.push(quadra(somma(cubi, "C0002104"), somma(cubi, "C0002102"), 0, "Iscritti per tipologia di adesione = iscritti per condizione professionale", "Ripartizioni degli iscritti non coerenti", {}, err));
      out.push(quadra(somma(cubi, "C0002102"), somma(i1, "C0000102"), 0, "Iscritti a fine trimestre = Tav. I.1 del mese di chiusura", "Iscritti non coerenti con la Tav. I.1"));
      const a = inizioPeriodo("T", d);
      const contribI1 = dateContabili("M", [+y]).filter((x) => x >= a && x <= d).reduce((t, m) => t + somma(CALC["I.1"](m), "C0000300"), 0);
      const contribI2 = ["C0006102", "C0006104", "C0006106"].reduce((t, v) => t + somma(cubi, v), 0);
      out.push(quadra(contribI2, contribI1, 0.05, "Contributi del trimestre = somma dei contributi mensili della Tav. I.1", "Contributi non coerenti con la Tav. I.1"));
      const prevD = dateContabili("T", [+y - 1, +y]).filter((x) => x < d).pop();
      if (prevD && D.serie.some((s) => s.fine === prevD)) {
        const ini = D.iscritti.filter((x) => attivo(x, prevD)).length;
        const nuovi = somma(cubi, "C0002302"); const usc = D.iscritti.filter((x) => x.uscita && inP(x.uscita.data, a, d)).length;
        out.push(quadra(ini + nuovi - usc, somma(cubi, "C0002102"), 0, `Movimentazione iscritti quadrata: ${ini} iniziali + ${nuovi} nuovi − ${usc} usciti`, "Movimentazione iscritti non quadrata"));
      }
    }
    if (tav === "I.3" || tav === "I.3B") {
      const s = SERIE.get(d);
      for (const c of F.comparti) {
        const f = (o) => o.COD_COMPARTO === c.cod;
        const att = ["C0008102", "C0008104", "C0008106", "C0008108", "C0008110", "C0008112", "C0008502", "C0008504", "C0008506", "C0008902", "C0008904", "C0009700"].reduce((t, v) => t + somma(cubi, v, f), 0);
        const andp = somma(cubi, "C0009100", f);
        out.push(quadra(att, andp, 0.05, `${c.nome}: attività − passività = patrimonio`, `${c.nome}: attività e passività non quadrano con il patrimonio`, {}, err));
        out.push(quadra(andp, s.comparti[c.id].patrimonio, 0.05, `${c.nome}: patrimonio = Tav. I.1 di fine periodo`, `${c.nome}: patrimonio diverso dalla Tav. I.1`));
        const tit = ["C0008104", "C0008106", "C0008108", "C0008110"].reduce((t, v) => t + somma(cubi, v, f), 0);
        const dep = posizioni(d).filter((p) => p.comparto === c.id).reduce((t, p) => t + p.controvalore, 0);
        const an = D.anomalie.find((x) => x.tipo === "prezzo_depositario" && x.data === d && COMP_OF_MANDATO(x.mandato) === c.id);
        const fix = an && !rett()["depositario:" + d + ":" + an.titolo] ? { fix: { id: "depositario:" + d + ":" + an.titolo, label: `Allinea il controvalore del titolo ${an.titolo} al prezzo della contabilità` } } : {};
        out.push(quadra(tit, dep, 0.05, `${c.nome}: titoli in bilancio = consistenze del depositario (Tav. I.16)`, `${c.nome}: titoli in bilancio diversi dalle consistenze del depositario`, fix));
      }
    }
    if (tav === "I.4") {
      const i1 = CALC["I.1"](d);
      for (const c of F.comparti) out.push(quadra(somma(cubi, "C0012300", (o) => o.COD_COMPARTO === c.cod), somma(i1, "C0000700", (o) => o.COD_COMPARTO === c.cod), 0.0005, `${c.nome}: valore quota = Tav. I.1`, `${c.nome}: valore quota diverso dalla Tav. I.1`, {}, err));
    }
    if (tav === "I.5") {
      const tot = somma(cubi, "C0016100"), mand = somma(cubi, "C0016900");
      out.push(quadra(tot, mand, 0.05, "Esposizione valutaria dei comparti = somma dei mandati", "Esposizione valutaria dei comparti diversa dalla somma dei mandati"));
    }
    if (tav === "I.7") {
      const perv = somma(cubi, "C0025100", (o) => o.TRATTAB === 1);
      out.push(quadra(somma(cubi, "C0025300"), perv, 0, "Reclami trattabili per reclamante = reclami trattabili pervenuti", "Ripartizione per reclamante incompleta", {}, err));
      out.push(quadra(somma(cubi, "C0025500"), perv, 0, "Reclami trattabili per area = reclami trattabili pervenuti", "Ripartizione per area incompleta", {}, err));
    }
    if (tav === "I.11") {
      for (const c of F.comparti) {
        const f = (o) => o.COD_COMPARTO === c.cod;
        const comp = ["C0021100", "C0021300", "C0021500", "C0021700", "C0021900"].reduce((t, v) => t + somma(cubi, v, f), 0);
        out.push(quadra(comp, somma(cubi, "C0022100", f), 0.1, `${c.nome}: somma dei saldi = variazione dell'ANDP`, `${c.nome}: saldi non coerenti con la variazione dell'ANDP`, {}, err));
        const an = D.contab.annuale[y].comparti[c.id];
        out.push(quadra(somma(cubi, "C0022100", f), an.patrimonio_fine - an.patrimonio_inizio, 0.1, `${c.nome}: variazione ANDP = patrimonio 31/12 − patrimonio inizio anno`, `${c.nome}: variazione ANDP non coerente con lo stato patrimoniale`));
      }
    }
    if (tav === "I.13") out.push(ok("Il fondo non eroga direttamente le rendite (convenzione assicurativa): nessuna riserva tecnica da segnalare"));
    if (tav === "I.16") {
      const cons = (cubi.find((c) => c.voce === "R1000022") || { righe: [] }).righe;
      const ko = cons.filter((r) => { const t = TIT.get(r.COD_TITOLO); return Math.abs(r.QUANTITA * unit(t, r._prezzo) - r.CONTROVALORE) > Math.max(1, r.CONTROVALORE * 0.0005); });
      const an = D.anomalie.find((x) => x.tipo === "prezzo_depositario" && x.data === d);
      out.push(ko.length ? avv(`${ko.length} consistenze con controvalore diverso da quantità × prezzo: ${ko.map((r) => r.COD_TITOLO).join(", ")}`, an && !rett()["depositario:" + d + ":" + an.titolo] ? { fix: { id: "depositario:" + d + ":" + an.titolo, label: `Allinea il controvalore del titolo ${an.titolo} al prezzo della contabilità` } } : {}) : ok("Controvalori coerenti con quantità e prezzi di fine periodo"));
      const ana = new Set(((CALC["I.14"](d).flatMap((c) => c.righe)) || []).map((r) => r.COD_TITOLO));
      const orfani = cons.filter((r) => !ana.has(r.COD_TITOLO));
      out.push(orfani.length ? err(`${orfani.length} titoli senza anagrafica nella Tav. I.14`) : ok("Ogni titolo in consistenza ha la sua anagrafica nella Tav. I.14"));
    }
    if (tav === "I.18") {
      const ana = new Set((CALC["I.17"](d)[0] || { righe: [] }).righe.map((r) => r.COD_DERIVATO));
      const pos = (cubi.find((c) => c.voce === "R1000042") || { righe: [] }).righe;
      out.push(pos.every((r) => ana.has(r.COD_DERIVATO)) ? ok("Ogni posizione in derivati ha la sua anagrafica nella Tav. I.17") : err("Posizioni in derivati senza anagrafica"));
    }
    if (["I.19", "I.20", "I.21"].includes(tav)) out.push(ok("Il fondo non detiene polizze assicurative di ramo I, III o V"));
    if (["I.22", "I.23", "I.24", "I.25"].includes(tav)) out.push(ok("Il fondo non detiene immobili né partecipazioni in società immobiliari"));
    if (tav === "I.26" || tav === "I.27") {
      const q4 = CALC["I.2"](`${y}-12-31`);
      if (tav === "I.26") {
        const att = cubi.find((c) => c.voce === "R1000111").righe.filter((r) => r.STATO !== 3).length;
        out.push(quadra(att, somma(q4, "C0002102"), 0, "Iscritti attivi = Tav. I.2 del quarto trimestre", "Iscritti attivi diversi dalla Tav. I.2"));
        const nv = cubi.find((c) => c.voce === "R1000111").righe.filter((r) => r.STATO === 2).length;
        out.push(quadra(nv, somma(q4, "C0019600"), 0, "Iscritti non versanti = Tav. I.2 (voce C00196)", "Iscritti non versanti diversi dalla Tav. I.2"));
      } else {
        const rap = cubi.find((c) => c.voce === "R1000120").righe;
        const cI27 = rap.reduce((t, r) => t + r.CONTR_ADERENTE + r.CONTR_DATORE + r.CONTR_TFR, 0);
        const cI2 = dateContabili("T", [+y]).reduce((t, q) => { const c = CALC["I.2"](q); return t + ["C0006102", "C0006104", "C0006106"].reduce((s, v) => s + somma(c, v), 0); }, 0);
        out.push(quadra(cI27, cI2, Math.max(1, rap.length * 0.01), "Contributi per iscritto = contributi dei quattro trimestri (Tav. I.2)", "Contributi per iscritto diversi dalla Tav. I.2"));
        const posT = rap.reduce((t, r) => t + r.POSIZIONE, 0);
        const patr = F.comparti.reduce((t, c) => t + SERIE.get(`${y}-12-31`).comparti[c.id].patrimonio, 0);
        out.push(quadra(posT, patr, Math.max(1, rap.length * 0.01), "Somma delle posizioni individuali = patrimonio di fine anno", "Somma delle posizioni individuali diversa dal patrimonio"));
      }
    }
    if (tav === "I.28") {
      const n = (cubi[0] || { righe: [] }).righe.length;
      const q = dateContabili("T", [+y]).reduce((t, x) => { const c = CALC["I.2"](x); return t + ["C0002700", "C0002902", "C0002906", "C0003300", "C0003500"].reduce((s, v) => s + somma(c, v), 0); }, 0);
      out.push(quadra(n, q, 0, "Uscite individuali = uscite dei quattro trimestri (Tav. I.2)", "Uscite individuali diverse dalla Tav. I.2"));
    }
    if (tav === "I.29") {
      const n = (cubi[0] || { righe: [] }).righe.length;
      out.push(quadra(n, somma(CALC["I.2"](`${y}-12-31`), "C0018900"), 0, "Pensionati = rendite in erogazione della Tav. I.2", "Pensionati diversi dalla Tav. I.2"));
    }
    if (tav.startsWith("II.")) {
      const vuoti = cubi.flatMap((c) => c.righe).filter((r) => !r.VALORE);
      out.push(vuoti.length ? err(`${vuoti.length} informazioni strutturali senza valore`) : ok("Informazioni strutturali complete"));
    }
    return out;
  }
  const COMP_OF_MANDATO = (cod) => (F.mandati.find((m) => m.cod === cod) || {}).comparto;

  // Modifiche manuali: { "tav|data": [{ voce, k, campo?, v }] }. k identifica l'osservazione (JSON delle
  // dimensioni) o la riga disaggregata (JSON dei campi non numerici); campo è il campo numerico della riga.
  const mods = (tav, d) => (opts.modifiche ? opts.modifiche()[tav + "|" + d] : null) || [];
  const chiaveRiga = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).filter(([kk]) => NUMDEC[kk] === undefined && !kk.startsWith("_"))));
  function applicaModifiche(cubi, lst) {
    for (const m of lst) {
      const c = cubi.find((x) => x.voce === m.voce); if (!c) continue;
      if (c.obs) { const o = c.obs.find((x) => JSON.stringify(x.dims) === m.k); if (o) { o._orig = o.v; o.v = m.v; o._mod = true; } }
      else { const o = c.righe.find((x) => chiaveRiga(x) === m.k); if (o && m.campo) { o._orig = o._orig || {}; o._orig[m.campo] = o[m.campo]; o[m.campo] = m.v; o._mod = true; } }
    }
    return cubi;
  }
  function calcola(tav, d) {
    const ml = mods(tav, d);
    const k = tav + "|" + d + "|" + JSON.stringify(rett()) + "|" + JSON.stringify(ml);
    if (cache.has(k)) return cache.get(k);
    const t = CATALOGO.find((x) => x.id === tav);
    const cubi = applicaModifiche(CALC[tav] ? CALC[tav](d) : [], ml);
    const controlli = [...controlliFormali(tav, cubi), ...controlliSpecifici(tav, d, cubi)];
    const n = cubi.reduce((s, c) => s + (c.obs || c.righe).length, 0);
    if (ml.length) controlli.push({ livello: "avviso", testo: `${ml.length} valori modificati a mano rispetto al calcolo dai dati del fondo` });
    const esito2 = controlli.some((c) => c.livello === "errore") ? "errore" : controlli.some((c) => c.livello === "avviso") ? "avviso" : "ok";
    const res = { tav, data: d, survey: surveyCode(t.survey), cubi, controlli, osservazioni: n, esito: esito2, impronta: impronta(cubi), modifiche: ml.length };
    cache.set(k, res);
    return res;
  }
  function impronta(cubi) { // firma breve dei valori, per riconoscere se i dati sono cambiati dopo la validazione
    let h = 2166136261;
    const s = JSON.stringify(cubi, (k, v) => (k.startsWith("_") ? undefined : typeof v === "number" ? Math.round(v * 1000) : v));
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, "0");
  }

  return {
    fondo: F, surveyCode, calcola, comparto, attivo, chiaveRiga,
    tavole: () => CATALOGO, date: (t, anni) => dateContabili(CATALOGO.find((x) => x.id === t).per, anni),
    svuotaCache: () => cache.clear(),
    decodifica(dim, v) {
      const dm = DIMDOM[dim];
      if (dm && DOM[dm] && DOM[dm][v] !== undefined) return `${v} · ${DOM[dm][v]}`;
      if (dim === "COD_COMPARTO") { const c = F.comparti.find((x) => x.cod === v); return c ? `${v} · ${c.nome}` : String(v); }
      if (dim === "COD_MANDATO") { const m = F.mandati.find((x) => x.cod === v); return m ? `${v} · ${m.gestore.split(" ")[0]} ${m.gestore.split(" ")[1] || ""}`.trim() : String(v); }
      if (dim === "COD_FONDO") return `${v} · ${F.denominazione}`;
      if (dim === "COD_SEZIONE") return `${v} · ${F.sezioni[0].nome}`;
      if (v === "" || v == null) return "— mancante —";
      return String(v);
    },
  };
}

root.StatMotore = { creaMotore, CATALOGO, SURVEY, DOM, DIMLAB, DIMDOM, NUMDEC, dateContabili, etichettaData, scadenza, inizioPeriodo, NON_DOVUTE_NOTE };
})(typeof window !== "undefined" ? window : globalThis);
