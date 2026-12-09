# StatificIO

Produzione delle segnalazioni statistiche e di vigilanza COVIP per i fondi pensione, con lo stesso stile e layout di Statements e Juicer (HEP Consulting & AI Technology).

## Cosa fa

- **Control room**: stato e avanzamento di ogni tavola per anno, per rilevazione e in una matrice tavole × periodi, con scadenze di invio, ritardi, anomalie aperte e registro delle attività.
- **Dati del fondo**: i file sorgente da cui si popolano le tavole, con anteprima ed esportazione CSV.
- **Produzione di prova**: elabora le tavole di un anno (tutte o per rilevazione e data contabile), esegue i controlli formali e di quadratura e registra l'elaborazione.
- **Tavole**: consultazione di ogni tavola per periodo (voci, sottovoci, variabili decodificate, valore e MISURA a virgola virtuale), controlli con rettifiche guidate e workflow di verifica e autorizzazione alla validazione:
  Elaborata → In verifica (Operatore) → Verificata (Verificatore, nota obbligatoria se ci sono avvisi) → Validata (Responsabile). Respinta e revoca riportano la tavola indietro. Se i dati cambiano dopo l'elaborazione (impronta diversa) la tavola non può avanzare.
- **Produzione XML**: un file per rilevazione e data contabile nel formato INFOSTAT, generato quando tutte le tavole sono validate (o come bozza per prove tecniche).
- **Storage**: archivio dei file XML con impronte delle tavole, verifica di coerenza, anteprima, download e ZIP annuale con `riepilogo.csv`.

## Riferimenti normativi

Manuale delle segnalazioni statistiche e di vigilanza dei fondi pensione (Circ. COVIP n. 250/2013, aggiornata con Circ. n. 5418 del 2 settembre 2026) e Modalità tecnico-operative per la trasmissione dei dati.

| Rilevazione | Tavole | Periodicità |
|---|---|---|
| AM2 | I.1 | mensile |
| AT2 | I.2 – I.7 | trimestrale |
| AA2 | I.9 | annuale |
| BL2 | I.3, I.11, I.13 | annuale (bilancio) |
| DT2 | I.14 – I.25 | trimestrale |
| DA2 | I.26 – I.29 | annuale |
| ST2 | II.1 – II.9 | strutturale |

L'ultima cifra del codice di rilevazione indica la tipologia di forma (2 = fondo negoziale). Le tavole I.10, I.12 e I.12.bis non sono dovute dai fondi negoziali; le voci delle ex I.8 e I.8.bis sono confluite nella I.2.

Codici voce (`C00001`…), codici riga (`R1000001`…), struttura del messaggio XML (`message`/`header`/`dataSegment`/`cube`/`obs`/`dim`), virgola virtuale e segnalazione vuota `SV000000` seguono il Manuale. **I codici di sottovoce, le codifiche di alcuni domini e i codici fondo/comparto/mandato sono illustrativi**: prima di un invio reale vanno allineati alle tavole di dominio ufficiali e validati con `message.xsd`/`cube.xsd` e con il file `esempio1.xml` pubblicati dalla COVIP.

## Struttura

```
index.html            interfaccia
css/statificio.css    stile (da Statements/Juicer)
js/motore.js          catalogo delle tavole, domini, calcolo e controlli
js/xml.js             costruzione del file XML INFOSTAT
js/app.js             applicazione (workflow, persistenza, UI)
data/*.json           dati sintetici del fondo 2025-2026
scripts/genera-dati.mjs  generatore dei dati sintetici (node scripts/genera-dati.mjs)
test/prova-motore.cjs    calcola tutte le tavole e stampa i controlli non superati
```

## Dati sintetici

Fondo pensione negoziale fittizio (ente segnalante `E99999`, 3 comparti, 4 mandati, ~2.600 iscritti). Le posizioni individuali, simulate mese per mese, determinano patrimonio, contributi e flussi, quindi le tavole quadrano tra loro. Due anomalie volute collaudano i controlli: un reclamo senza area di attività (T2 2026, errore bloccante) e un prezzo non aggiornato del depositario (T3 2026, avviso su I.3 e I.16); entrambe si correggono con una rettifica tracciata.

## Persistenza

Pubblicata come artifact, l'app salva stati, elaborazioni, rettifiche, eventi e indice dei file nel database dell'artifact e il contenuto degli XML negli asset. Aperta in locale (`python3 -m http.server`) funziona in memoria per la sola sessione.
