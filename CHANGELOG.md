# Registro aggiornamenti — Star Party

## 12 dicembre 2026 — Stellar FX: nuova grafica per tutti i minigiochi 3D

### Grafica 3D (nuovo modulo `three-fx.js`)
- Pipeline grafica condivisa per Star Kart, Star Pogo Rush, Tronchi Rotanti, Pavimento traditore, Nascondino al parco, Dente del destino, Scalinata del Destino, Salto orbitale e Torre.
- Rendering HDR con bloom morbido, tone mapping neutro, saturazione e contrasto calibrati, vignettatura, grana leggera e anti-aliasing multisample.
- Contorni cartoon automatici attorno a personaggi e oggetti e rim light sui bordi dei modelli.
- Ombre morbide anche nei minigiochi che non le avevano, con area d'ombra che segue la telecamera.
- Illuminazione ambientale (riflessi) per i materiali e cielo sfumato al posto della tinta unita; gli scenari spaziali mantengono il cielo nero.
- Particelle luminose che fluttuano nella scena.
- Qualità adattiva: se il dispositivo rallenta, gli effetti si riducono da soli. Disattivabile con `?fx=off` nell'indirizzo.

### Interfaccia (nuovo foglio `minigame-ui.css`)
- HUD in vetro con numeri dorati, titoli in rilievo e badge "live" animati.
- Finestra di gioco con cornice luminosa animata.
- Classifiche con colori oro, argento e bronzo e riga del giocatore evidenziata.
- Pulsanti touch in rilievo con colori dedicati (accelera, freno, derapata, oggetto, salta) ed effetto di pressione.
- Joystick virtuali, banner, conti alla rovescia e barre di avanzamento ridisegnati.
- Rispetto dell'opzione di sistema "riduci movimento".


## 12 dicembre 2026

### Nuovo minigioco: Tronchi Rotanti
- Aggiunta una corsa a ostacoli 3D con visuale in prima persona.
- Creato un percorso ambientato in un canyon verdeggiante, con tronchi rotanti, martelli oscillanti, massi, spazzate meccaniche e tratti di passerella interrotti.
- Ogni giocatore visualizza soltanto il proprio percorso; la classifica multiplayer mostra in tempo reale la percentuale rimanente di ciascun concorrente.
- Vince chi raggiunge il traguardo nel minor tempo; allo scadere viene considerato anche il progresso raggiunto.
- Aggiunti comandi da tastiera e pulsanti touch.
- Integrato il minigioco nel sorteggio, nella risoluzione dei risultati e nei criteri di spareggio.


## 12 dicembre 2026 — Migliorie a Tronchi Rotanti
- Abbassata la velocità di corsa e resa più permissiva la fisica del salto.
- Ridotte le penalità e semplificata la disposizione degli ostacoli per una difficoltà più accessibile.
- Aggiunto un avviso visivo che segnala i tronchi in arrivo e indica quando saltare.
- Spostati gli alberi rocciosi e le montagne ai lati del canyon, lasciando libero il tracciato.
- Aggiunto un pad touch sovrapposto all'angolo inferiore del minigioco, con direzioni e pulsante Salta; input touch immediato e gestione del rilascio del dito.


### Tronchi Rotanti — controlli mobile
- Sostituito il vecchio gruppo di frecce con un pad analogico virtuale trascinabile nell'angolo inferiore sinistro.
- Aggiunto nell'angolo inferiore destro un pulsante verde SALTA con etichetta "SCHIACCIA PER SALTARE".
- Il pad rileva direzione e intensità del trascinamento e azzera il movimento quando si solleva il dito.


### Tronchi Rotanti — visuale in terza persona
- Sostituita la visuale in prima persona con una telecamera ravvicinata alle spalle del concorrente, leggermente rialzata e con inseguimento fluido.
- Aggiunto un personaggio 3D visibile con animazioni di corsa e movimento degli arti durante la gara.
- Mantenuti il pad analogico mobile e il pulsante verde per saltare.

- Corretto l'orientamento del volto del personaggio per renderlo rivolto verso la telecamera in terza persona.


### Ripristino avvio Star Party
- Ripristinata la versione precedente e stabile del modulo Tronchi Rotanti dopo una regressione comparsa con la modifica alla visuale in terza persona.
- Mantenuti il pad analogico e il pulsante SALTA; ripristinata temporaneamente la visuale precedente.
- Aggiornato il riferimento del modulo per evitare che il browser riutilizzi una copia in cache.


## Tronchi Rotanti – visuale in terza persona
- Aggiunto un personaggio 3D visibile per intero, con animazioni di corsa, salto e caduta.
- Telecamera rialzata dietro al concorrente, con inseguimento fluido.
- Pad analogico e pulsante verde SALTA mantenuti.
- Gara a tempo e progressi individuali invariati: ogni giocatore vede il proprio percorso.
