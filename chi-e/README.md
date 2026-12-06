# Chi è? · La galleria dei volti
Quiz di cultura generale per 1–4 giocatori sullo stesso schermo. Italiano. Ogni giocatore ha un livello indipendente; categoria ed epoca si possono cambiare tra i turni. L'opzione casuale seleziona tra tutte le categorie o epoche.

## Avvio locale (Python, senza installazioni)
```sh
python -m http.server 8000
```
Apri http://localhost:8000. Il motore di selezione e risposta è in engine.py, eseguito nel browser mediante Pyodide (CDN); se non disponibile, app.js contiene un motore compatibile. Per le immagini serve una connessione Internet. Non sono salvati nomi o punteggi su server.

Il catalogo italiano è in catalog.txt: 15 gruppi categoria/epoca, ciascuno con quattro livelli editoriali. Le immagini vengono richieste in tempo reale via MediaWiki PageImages (licenza libera); il collegamento alla fonte appare dopo la risposta. La ricerca live Wikidata amplia il catalogo quando possibile; per i nomi scoperti automaticamente la popolarità è una stima della difficoltà e la data di nascita è una proxy dell'epoca. Nessun ritratto viene ripetuto durante la stessa partita. Se Wikimedia non ha una miniatura utilizzabile il gioco passa a un altro candidato.

Le alternative provengono da cohorts.txt, un repertorio indipendente di omologhi per sesso, epoca, ambito e generazione. Il motore penalizza i nomi già comparsi, soprattutto nei turni recenti; i gruppi meno popolati possono ripetere alcuni nomi nel lungo periodo. La scoperta online richiede metadati compatibili.
