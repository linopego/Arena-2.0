# Regia Gelsi

Sito per mandare loop, immagini e animazioni sui ledwall de La Casa dei Gelsi, al posto di GrandVJ.

## Uso

Serve Chrome sul PC regia, con il monitor dei ledwall impostato in Windows su **Estendi questi schermi**.

1. Apri il sito. Usa sempre lo stesso indirizzo: i file caricati restano legati a quello.
2. Premi **Apri sui ledwall** e consenti a Chrome di gestire le finestre su più schermi. Poi premi **Metti a schermo intero**.
3. Premi **Pattern di test**: di ogni schermo devono vedersi nome e bordo sui quattro lati. Se non coincidono, apri **Mappa schermi**: **Griglia di misura** scrive sui ledwall le coordinate in pixel, da riportare nella tabella. Le modifiche si vedono subito.
4. Trascina i file nella griglia e premi una grafica per mandarla in onda. Premila di nuovo per toglierla.

**Bank:** doppio clic sul nome per cambiarlo. Trascina una grafica per spostarla, anche sul nome di un altro bank.

**Matita su una grafica:** nome, ledwall su cui va, adattamento, velocità e pad.

## Dove va una grafica

- **Unica su tutti i ledwall:** una sola scena stesa sulla parete, 2048×512. In alto, da x 896 a 1152, c'è lo stacco tra CENTRALE e DX: lì non si vede.
- **Ripetuta su ogni ledwall:** la stessa grafica su ciascuno, per esempio un logo.
- **CENTRALE** o **DX** (896×256), **FASCIA** (2048×256): solo lì, gli altri restano come sono.
- **Monitor intero, come GrandVJ:** il file si stende su tutto il monitor senza correzioni.

Al caricamento l'app propone la destinazione da proporzioni e nome del file (`natale_DX.mp4`).

## Tempo

I BPM si impostano a mano, con **Tap** o con **Ascolta la musica**, che li ricava dall'ingresso audio del PC.

Un video segue il tempo se in **Velocità** scegli quanti battiti deve durare il loop. Le animazioni HTML possono seguirlo ascoltando questo messaggio:

```js
addEventListener("message", ({ data }) => {
  if (data.type !== "regia:tempo") return;
  // data.bpm: battiti al minuto. data.beatAt: istante (Date.now) di un battito.
});
```

## Pad (Panda MINI)

Premi **Pad** e collega il controller. Per dare un pad a una grafica: matita, **Assegna pad**, premi il pad. Lo stesso pad può lanciare una grafica diversa in ogni bank. Se il controller non risponde, chiudi GrandVJ: su Windows spesso lo usa un solo programma alla volta.

## Telefono

Funziona con il solo Wi-Fi del locale, senza internet, tramite un piccolo programma sul PC regia.

1. Installa [Node.js](https://nodejs.org) (solo la prima volta).
2. Dal pannello, **Telefono**, scarica nella stessa cartella `telecomando.mjs` e `telecomando.bat`.
3. Doppio clic su `telecomando.bat`: mostra il PIN e l'indirizzo. Se Windows lo chiede, consenti le reti private.
4. Scrivi il PIN nel pannello, poi apri l'indirizzo sul telefono ed entra con lo stesso PIN.

Il PIN sta in `telecomando-pin.txt`, accanto al programma: per cambiarlo modifica il file e riavvia. Il pannello deve restare aperto sul PC. Il collegamento non è cifrato: usa il Wi-Fi dello staff, non quello degli ospiti.

## File accettati

- Video MP4 (H.264) o WebM, riprodotti in loop e senza audio
- Immagini PNG, JPG, SVG, GIF, WebP
- Animazioni HTML in un unico file. Se caricano risorse da internet, quelle richiedono la rete.

## Da sapere

- I file restano nel browser del PC su cui li carichi: non vanno su internet e non compaiono sugli altri computer. Conserva gli originali. Cancellare i dati del sito in Chrome li elimina.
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
