# Star Party · Board Rush — Alpha 0.2
Prototipo fan-made per 2–8 partecipanti e 5–20 round. Tabellone CSS 3D con 32 caselle, CPU, Memory cosmico, Cristalli del destino. Roster di otto personaggi: SpongeBob, Zatch Bell, Gumball, Francine, Gwen, Ren, Robot Boy, Peridot. Nuova interfaccia Neon Carnival.

## Test
Apri index.html via un server HTTP locale (es. python -m http.server 8000) e prova la modalità CPU. Per l'online, Firebase tabellone-dinguz è già configurato nel codice. Abilita autenticazione anonima, crea Firestore e pubblica firestore.rules nella console Firebase. Per test con due utenti, usa due profili browser diversi. Se necessario, autorizza mainbow03.github.io in Firebase Authentication.

## GitHub Pages
Workflow automatico su main. Se il sito non è già abilitato e il token Actions non può abilitarlo, apri Settings → Pages → Source → GitHub Actions e avvia il workflow Deploy Star Party.
URL atteso: https://mainbow03.github.io/tabellone-dinguz/

## Limiti alpha
La build usa un singolo index.html autonomo, con motore, rete e stile organizzati in sezioni. Motore client-side e regole Firestore per gruppi fidati, senza anti-cheat completo. Il multiplayer reale richiede configurazione e verifica Firebase. Timer client, host connesso per CPU, nessun trasferimento host. Le immagini sono riferimenti esterni forniti dall'utente, con fallback a icona. Progetto non ufficiale: verificare i diritti d'uso delle immagini e dei personaggi prima di una distribuzione pubblica estesa. Solo monete di gioco, senza acquisti o puntate.


## Star Reality
Nuova modalità separata, `star-reality.html`. Cast da 4 a 21 concorrenti (massimo 3 squadre), assegnazione casuale o manuale, soglia merge, durata social, 2/3 finalisti e finale a sfida o giuria automatica. Tutti i rapporti partono da 0; i bot votano il concorrente eliminabile con meno amicizia, sorteggiando soltanto tra i pari. Pareggio di eliminazione: revoto quando possibile, poi sorteggio tra i pari.
- `reality-core.js`: motore e punteggi per ogni concorrente.
- `reality-island.js`, `reality-cast.js`: scena, personaggi con fallback e geometria raggruppata.
- `reality-app.js`: interfaccia e controlli PC/mobile.
- `reality-online.js`: stanze Firestore isolate in `realityRooms`, con input privati (leggibili dal giocatore e dall'host) e posizioni aggiornate soltanto durante la fase social.
### Online: preparazione necessaria
Pubblicare le regole aggiornate in `firestore.rules` nella console Firebase, verificare autenticazione anonima, poi provare con due profili browser diversi. L'host deve rimanere connesso per avanzare la stagione. Il rejoin avviene con lo stesso account anonimo e codice. Le regole sono per gruppi fidati, non un anti-cheat completo. Il rendering WebGL, le regole live e la sincronizzazione tra dispositivi richiedono test reali. I tre minigiochi iniziali sono dedicati alla nuova modalità; i minigiochi del Party non sono ancora integrati.
