# Star Party · Board Rush — Alpha 0.2
Prototipo fan-made per 2–8 partecipanti e 5–20 round. Tabellone CSS 3D con 32 caselle, CPU, Memory cosmico, Cristalli del destino. Roster di otto personaggi: SpongeBob, Zatch Bell, Gumball, Francine, Gwen, Ren, Robot Boy, Peridot. Nuova interfaccia Neon Carnival.

## Test
Apri index.html via un server HTTP locale (es. python -m http.server 8000) e prova la modalità CPU. Per l'online, Firebase tabellone-dinguz è già configurato nel codice. Abilita autenticazione anonima, crea Firestore e pubblica firestore.rules nella console Firebase. Per test con due utenti, usa due profili browser diversi. Se necessario, autorizza mainbow03.github.io in Firebase Authentication.

## GitHub Pages
Workflow automatico su main. Se il sito non è già abilitato e il token Actions non può abilitarlo, apri Settings → Pages → Source → GitHub Actions e avvia il workflow Deploy Star Party.
URL atteso: https://mainbow03.github.io/tabellone-dinguz/

## Limiti alpha
La build usa un singolo index.html autonomo, con motore, rete e stile organizzati in sezioni. Motore client-side e regole Firestore per gruppi fidati, senza anti-cheat completo. Il multiplayer reale richiede configurazione e verifica Firebase. Timer client, host connesso per CPU, nessun trasferimento host. Le immagini sono riferimenti esterni forniti dall'utente, con fallback a icona. Progetto non ufficiale: verificare i diritti d'uso delle immagini e dei personaggi prima di una distribuzione pubblica estesa. Solo monete di gioco, senza acquisti o puntate.


## Minigioco aggiunto — Tronchi Rotanti

Corsa a ostacoli 3D in una mappa condivisa: tutti i giocatori corrono insieme attraverso 7 zone (tronchi rotolanti, spazzatrici, fiume, mulino con martelli, canyon con massi, voragine con piattaforme mobili, rettilineo finale). Comandi WASD/frecce, salto con Spazio e SPINTONA con E (afferra chi ti è vicino e lo lancia indietro, ricarica 8 s); su touchscreen joystick e pulsanti dedicati. Quando arriva il penultimo giocatore compare la CONCLUSIONE e poi la classifica. Implementazione separata in `log-race-minigame.js`.


## Minigioco aggiunto — Tempesta in porto

Regata di barche a vela in 3D nella baia al tramonto. Passa tra le 10 boe nell'ordine giusto sfruttando il vento (al traverso si va più veloci, controvento si rallenta) e usa la RAFFICA per uno scatto. A metà gara arriva il temporale con pioggia, fulmini e onde alte. Ogni giocatore naviga nella propria baia e vede gli avversari come barche fantasma. La gara si chiude quando arriva il penultimo concorrente. Implementazione separata in `sail-race-minigame.js`.


## Minigioco aggiunto — Pesca della fortuna

Minigioco 3D al porto: il pescatore Baffo regala 5 diamanti a ogni giocatore, poi 60 secondi per raccogliere più perle. Si pesca mirando alle ombre nell'acqua, si acchiappano i gabbiani con la perla, si scoppiano le bolle, si ripescano le bottiglie, si scaccia il polpo ladro e si sfrutta la marea d'oro finale. I diamanti comprano amo d'oro e lampara. Implementazione separata in `fishing-minigame.js`.
