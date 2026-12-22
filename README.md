# Regia Gelsi

Pilota i ledwall de La Casa dei Gelsi con grafiche disegnate dal vivo.

**Stato:** tappa 1 di 6. Ci sono la mappa degli schermi e il pattern di test.

## Avvio sul PC regia

1. Installa [Node.js](https://nodejs.org) 22.18 o successivo.
2. Nella cartella del progetto, la prima volta e dopo ogni aggiornamento (serve la rete):

   ```
   npm ci
   npm run build
   ```

3. Per avviare l'app, anche senza rete:

   ```
   npm start
   ```

4. Apri http://localhost:3000 per controllare la mappa.

## Uscita a schermo intero sul secondo monitor

1. In Windows, *Impostazioni > Sistema > Schermo*: scegli **Estendi questi schermi**. La risoluzione del monitor verso il processore LED deve contenere tutto il canvas.
2. Premi `Win + R` e lancia il comando qui sotto. Sostituisci `1920` con la larghezza del monitor principale, se il secondo sta alla sua destra:

   ```
   chrome --kiosk --user-data-dir=C:\regia-gelsi-chrome --window-position=1920,0 --disable-backgrounding-occluded-windows http://localhost:3000/output
   ```

3. Controlla che di ogni schermo si vedano nome e bordo su tutti e quattro i lati.

Per chiudere: `Alt + F4`.

## Mappa degli schermi

La mappa è in `config/mappa.json`, in pixel dall'angolo in alto a sinistra. Dopo una modifica basta ricaricare la pagina. Se c'è un errore (schermo fuori dal canvas, sovrapposizioni), la pagina iniziale lo spiega.

La posizione della FASCIA e l'altezza del canvas (600) sono **provvisorie**.

## Pagine

- `/`: riepilogo della mappa
- `/output`: uscita a grandezza reale, 1 pixel = 1 pixel LED
- `/output?fit=1`: anteprima ridotta alla finestra

## Sviluppo

```
npm run dev
npm test
npm run typecheck
```

A ogni push Vercel pubblica una versione da guardare. Durante le serate si usa quella sul PC regia, che funziona senza rete.
