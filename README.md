# Regia Gelsi

Sito per mandare loop, immagini e animazioni sui ledwall de La Casa dei Gelsi, al posto di GrandVJ.

## Uso

Serve Chrome sul PC regia, con il monitor dei ledwall impostato in Windows su **Estendi questi schermi**.

1. Apri il sito. Usa sempre lo stesso indirizzo: i file caricati restano legati a quello.
2. Premi **Apri sui ledwall** e consenti a Chrome di gestire le finestre su più schermi. Poi clicca una volta sulla finestra che si apre, per lo schermo intero.
3. Premi **Pattern di test**: di ogni schermo devono vedersi nome e bordo sui quattro lati. Se non coincidono, correggi i numeri in **Mappa schermi**.
4. Trascina i file nella pagina e premi su un contenuto per mandarlo in onda. Premilo di nuovo per toglierlo.

Con **Modifica** scegli per ogni contenuto dove va:

- **Tutta l'uscita**: un solo file disteso su tutti gli schermi, come i vecchi MP4 di GrandVJ
- **Ogni schermo**: lo stesso file ripetuto su ciascuno schermo
- **un singolo schermo**: gli altri restano come sono

## File accettati

- Video MP4 (H.264) o WebM, riprodotti in loop e senza audio
- Immagini PNG, JPG, SVG, GIF, WebP
- Animazioni HTML in un unico file. Se caricano risorse da internet, quelle richiedono la rete.

## Da sapere

- I file restano nel browser del PC su cui li carichi: non vanno su internet e non compaiono sugli altri computer. Conserva gli originali. Cancellare i dati del sito in Chrome li elimina.
- Dopo la prima apertura il sito parte anche senza rete.
- La mappa iniziale è in `config/mappa.json`; quella cambiata dal pannello resta nel browser. La posizione della FASCIA e l'altezza 600 sono provvisorie.

## Sviluppo

Node.js 22.18 o successivo.

```
npm ci
npm run dev
npm test
npm run typecheck
```

A ogni push Vercel pubblica una nuova versione.
