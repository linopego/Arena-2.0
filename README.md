# Regia Gelsi

Sito per mandare loop, immagini e animazioni sui ledwall de La Casa dei Gelsi, al posto di GrandVJ.

## Uso

Serve Chrome sul PC regia, con il monitor dei ledwall impostato in Windows su **Estendi questi schermi**.

1. Apri il sito. Usa sempre lo stesso indirizzo: i file caricati restano legati a quello.
2. Premi **Apri sui ledwall** e consenti a Chrome di gestire le finestre su più schermi. Poi premi **Metti a schermo intero**.
3. Premi **Pattern di test**: di ogni schermo devono vedersi nome e bordo sui quattro lati. Se non coincidono, apri **Mappa schermi**: **Griglia di misura** scrive sui ledwall le coordinate in pixel, da riportare nella tabella. Le modifiche si vedono subito.
4. Trascina i file nella griglia e premi una grafica per mandarla in onda. Premila di nuovo per toglierla.

**Durata:** ogni video mostra quanto dura e, mentre è in onda, a che punto è arrivato.

**Se un video scatta:** la matita sul video in onda mostra la fluidità reale. Attacca il portatile alla corrente, premi **Spegni anteprima** e, se è uguale su tutta la parete, usa **Unica su tutti i ledwall**. Se il file è in 4K premi **Alleggerisci**: il sito lo rifà largo 1920 e a 25-30 fotogrammi, tiene l'audio e lo sostituisce. Per i file esterni chiedi MP4 H.264, 1920 di larghezza, 30 fotogrammi al secondo.

**Bank:** doppio clic sul nome per cambiarlo. Trascina una grafica per spostarla, anche sul nome di un altro bank.

**Matita su una grafica:** nome, ledwall su cui va, livello, adattamento, velocità, pad o tasto.

## Dove va una grafica

- **Unica su tutti i ledwall:** una sola scena stesa sulla parete, 2048×512. In alto, da x 896 a 1152, c'è lo stacco tra CENTRALE e DX: lì non si vede.
- **Sui ledwall che scelgo:** accendi quelli che vuoi tra **CENTRALE**, **DX** (896×256) e **FASCIA** (2048×256). La grafica si ripete su ciascuno, gli altri restano come sono.
- **Monitor intero, come GrandVJ:** il file si stende su tutto il monitor senza correzioni.

La posizione scelta con la matita per un loop **resta anche per quelli lanciati dopo**, da mouse, pad, tasti, telefono e cambio automatico. Si legge e si cambia sotto l'anteprima, in **I prossimi loop vanno**. Con **Ognuno dove è impostato** ogni grafica torna alla sua. I loghi tengono sempre la loro posizione.

**Adattamento**, nella matita: **Riempi** taglia i bordi in più, **Stira** deforma il file fino a riempire tutto, **Mostra intero** lascia le parti vuote nere. Con due o più ledwall, **Uno solo, steso su tutti** allunga una sola immagine su quelli scelti invece di ripeterla. Queste due scelte valgono solo per quella grafica. Le pagine HTML da stirare devono essere fatte a 2048×512.

**Regola a mano**, nella matita: larghezza, altezza e spostamento in percentuale, con cursori o numeri, mentre i ledwall seguono. Se la grafica si ripete su più ledwall, ognuno può avere le sue misure. Restano salvate per quella grafica; **Azzera** le toglie.

Al caricamento l'app propone la destinazione da proporzioni e nome del file (`natale_DX.mp4`).

## Audio

In **Audio** scegli l'uscita del PC da cui suonano i video, di solito la stessa delle preferenze di GrandVJ, e la controlli con **Suono di prova**. Le pagine HTML suonano sempre sull'uscita predefinita di Windows. **Volume** regola tutto; per zittire un solo file: matita, **Audio: Muto**. Una grafica ripetuta sui tre ledwall suona una volta sola. Le anteprime sono mute. **Blackout** spegne le immagini, non il suono. Il volume non agisce sulle pagine HTML.

Se Chrome blocca il suono, il pannello lo dice: basta un clic sulla finestra dei ledwall.

## Logo sopra il loop

Nella matita, **Livello: Sopra (logo)**. La grafica sta sopra il loop, che continua sotto anche quando lo cambi. Serve il fondo trasparente: PNG, SVG o pagina HTML senza sfondo. Le immagini con "logo" nel nome ci vanno da sole.

## Prova prima di mandare in onda

Con **Prova prima di mandare in onda** le grafiche che premi compaiono solo nel riquadro **In prova**. **Manda in onda** le porta sui ledwall tutte insieme. Vale per mouse, pad e tasti; il telefono, **Togli tutto** e **Blackout** agiscono sempre in sala.

## Cambio automatico

Apri un bank, scegli la durata e premi **Automatico**: le grafiche si alternano in ordine di posto, saltando i loghi. Un lancio a mano resta in onda per la durata scelta, poi il giro riprende. **Togli tutto** lo ferma.

## Copia di sicurezza

**Copia di sicurezza** scarica un file `.regia` con grafiche, bank, pad, tasti e mappa. Caricarlo, anche su un altro PC, sostituisce tutto quello che c'è.

## Tempo

I BPM si impostano a mano, con **Tap** o con **Ascolta la musica**, che li ricava dall'ingresso audio del PC.

**Lancio** decide quando parte una grafica: subito, sul prossimo battito o sulla prossima battuta. Finché aspetta si legge "In attesa", e premendola di nuovo si annulla. Per far cadere bene la battuta, inizia a premere **Tap** sull'uno.

**Loop a ritmo** fa seguire la musica ai loop: la velocità si adatta ai BPM e l'immagine pulsa sui bassi. Il cursore accanto decide quanto. Vale per i video fino a 30 secondi senza audio; dalla matita, **Con la musica** lo impone o lo toglie a ogni grafica. In alternativa **Velocità** fissa quanti battiti dura un loop. **Tap** corregge i BPM a mano senza spegnere l'ascolto.

**Visual** contiene animazioni pronte che si muovono con bassi, voci e acuti. I colori si scelgono dalla matita.

Le pagine HTML possono seguire tempo e musica ascoltando questi messaggi:

```js
addEventListener("message", ({ data }) => {
  // data.bpm: battiti al minuto. data.beatAt: istante (Date.now) di un battito.
  if (data.type === "regia:tempo") { /* ... */ }
  // data.bass, data.mid, data.high, data.energy: da 0 a 1, a ogni fotogramma.
  if (data.type === "regia:music") { /* ... */ }
});
```

## Pad e tasti

Per il Panda MINI premi **Pad e tasti** e collega il controller. I tasti del computer funzionano subito. Per assegnarli a una grafica: matita, **Assegna pad o tasto**, premi il pad o il tasto. Lo stesso può lanciare una grafica diversa in ogni bank. Se il controller non risponde, chiudi GrandVJ: su Windows spesso lo usa un solo programma alla volta.

## Telefono

Funziona con il solo Wi-Fi del locale, senza internet, tramite un piccolo programma sul PC regia.

1. Installa [Node.js](https://nodejs.org) (solo la prima volta).
2. Dal pannello, **Telefono**, scarica nella stessa cartella `telecomando.mjs` e `telecomando.bat`.
3. Doppio clic su `telecomando.bat`: mostra il PIN e l'indirizzo. Se Windows lo chiede, consenti le reti private.
4. Scrivi il PIN nel pannello, poi apri l'indirizzo sul telefono ed entra con lo stesso PIN.

Il PIN sta in `telecomando-pin.txt`, accanto al programma: per cambiarlo modifica il file e riavvia. Il pannello deve restare aperto sul PC. Il collegamento non è cifrato: usa il Wi-Fi dello staff, non quello degli ospiti.

## File accettati

- Video MP4 (H.264) o WebM, riprodotti in loop con il loro audio
- Immagini PNG, JPG, SVG, GIF, WebP
- Animazioni HTML in un unico file. Se caricano risorse da internet, quelle richiedono la rete.

## Da sapere

- I file restano nel browser del PC su cui li carichi: non vanno su internet e non compaiono sugli altri computer. Cancellare i dati del sito in Chrome li elimina: tieni una copia di sicurezza.
- Dopo la prima apertura il sito parte anche senza rete.
- La mappa iniziale è in `config/mappa.json`; quella cambiata dal pannello resta nel browser. Le misure sono in pixel LED, rilevate sul posto il 22/12/2026: il canvas 2048×900 si stende sul monitor (1920 di larghezza) e il processore lo riporta alle proporzioni giuste.

## Sviluppo

Node.js 22.18 o successivo.

```
npm ci
npm run dev
npm test
npm run typecheck
```

A ogni push Vercel pubblica una nuova versione.
