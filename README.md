# StatificIO

Produzione delle segnalazioni statistiche e di vigilanza COVIP per i fondi pensione, con lo stesso stile e layout di Statements e Juicer (HEP Consulting & AI Technology).

## Cosa fa

- **Control room**: stato e avanzamento di ogni tavola per anno, per rilevazione e in una matrice tavole × periodi colorata per stato (grigio da elaborare, giallo elaborata, ambra in verifica, arancione verificata, grigio scuro validata, rosso respinta), con filtri per stato, rilevazione e anomalie, legenda, scadenze di invio, ritardi e registro delle attività.
- **Dati del fondo**: la sorgente dati da cui si popolano le tavole, con anteprima ed esportazione CSV.
- **Produzione di prova**: scegli il periodo (tutto l'anno o un fine mese: a fine mese le mensili, a fine trimestre anche le trimestrali, a dicembre anche le annuali) e la periodicità; l'elenco delle tavole dovute si seleziona o deseleziona singolarmente o per rilevazione. Esegue i controlli formali e di quadratura e registra l'elaborazione.
- **Tavole**: consultazione di ogni tavola per periodo in due viste, a schede oppure in Formato Covip (lo schema del Manuale) (voci e sottovoci in riga, comparti o mandati in colonna con il totale, variabili di classificazione e loro domini; per le tavole disaggregate il tracciato con le variabili in colonna), controlli con rettifiche guidate e workflow di verifica e autorizzazione alla validazione:
  Elaborata → In verifica (Operatore) → Verificata (Verificatore, nota obbligatoria se ci sono avvisi) → Validata (Responsabile). Respinta e revoca riportano la tavola indietro. Il prossimo passo si esegue anche dall'elenco delle tavole o in blocco (l'approvazione delle verifiche può includere le tavole con avvisi, con nota). Ogni scheda ha il tasto Modifica per correggere i valori a mano: le modifiche si salvano con nota obbligatoria, restano tracciate, entrano nel file XML, generano un avviso nei controlli e riportano la tavola in stato Elaborata; si possono ripristinare i valori calcolati. Se i dati cambiano dopo l'elaborazione (impronta diversa) la tavola non può avanzare.
- **Produzione XML**: un file per rilevazione e data contabile nel formato INFOSTAT, generato quando tutte le tavole sono validate (o come bozza per prove tecniche).
- **Storage**: archivio dei file XML con impronte delle tavole, esito della validazione XSD, verifica di coerenza, anteprima, download e ZIP annuale con `riepilogo.csv`; validazione di file XML prodotti altrove e download degli schemi COVIP.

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

Il formato XML segue `schemi/message.xsd`, `schemi/cube.xsd` ed `schemi/esempio13.xml` della COVIP: namespace `message` sul documento e `cube` sui cubi, `timeProduction` nel formato `aaaa-mm-gg hh:mm:ss`, un `<cube id="{SURVEY}_{VOCESOTVOCE}" lastObsId="0">` per ogni osservazione con un solo `<obs id="0">`, variabili come `<dim name value/>`, virgola virtuale e segnalazione vuota `SV000000`. Come nell'esempio, le osservazioni di comparto riportano COD_FONDO, COD_SEZIONE e COD_COMPARTO (codici costruiti per concatenazione: fondo 2999, sezione 299901, comparti 29990101…, mandati 2999010101…) e la voce C00001 è ripartita nelle sottovoci 02 (per condizione professionale) e 04 (per tipologia di adesione); la stessa ripartizione è applicata per analogia a C00021 e C00023.

Tutti i 48 file generabili per il 2025-2026 sono validi con xmllint contro gli XSD (`node test/valida-xsd.cjs`). Nell'app ogni file è validato anche con i controlli di coerenza INFOSTAT; da notare che `esempio13.xml`, pur valido per l'XSD, contiene spazi negli id di alcuni cubi e nel nome ` MISURA `, che il validatore segnala.

**Restano illustrativi** i codici delle sottovoci diverse da quelle dell'esempio, alcune codifiche dei domini e i codici fondo/comparto/mandato: prima di un invio reale vanno allineati alle tavole di dominio ufficiali.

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
test/valida-xsd.cjs      genera tutti i file XML e li valida con xmllint
schemi/                  message.xsd, cube.xsd, esempio13.xml (COVIP)
```

## Dati sintetici

Fondo pensione negoziale fittizio (ente segnalante `E99999`, 3 comparti, 4 mandati, ~2.600 iscritti). Le posizioni individuali, simulate mese per mese, determinano patrimonio, contributi e flussi, quindi le tavole quadrano tra loro. Due anomalie volute collaudano i controlli: un reclamo senza area di attività (T2 2026, errore bloccante) e un prezzo non aggiornato del depositario (T3 2026, avviso su I.3 e I.16); entrambe si correggono con una rettifica tracciata.

## Persistenza

Pubblicata come artifact, l'app salva stati, elaborazioni, rettifiche, eventi e indice dei file nel database dell'artifact e il contenuto degli XML negli asset. Aperta in locale (`python3 -m http.server`) funziona in memoria per la sola sessione.
