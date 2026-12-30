# Cursori: zampa e topo, messi da parte

Scelto il set `cartoon`, in uso da `src/cursors.css`. Qui ci sono gli altri due, completi: un disegno per ogni stato
(`default`, `pointer`, `grab`, `grabbing`, `text`, `no`, `zoom`). Questa cartella sta fuori da `src/`: non entra nella
build e non arriva al browser.

| Set | File in `src/assets/cursors` | In più |
|---|---|---|
| Zampa di gatto color cenere | `zampa-*.svg` | |
| I topi di Isabella | `topo-*.svg` | `components/mouse-tracks`, le impronte color guado dietro al puntatore |

## Metterne uno al posto del cartoon

1. Copiare i suoi sette file in `src/assets/cursors/`.
2. In `src/cursors.css` sostituire le sette righe `--cursor-*` con quelle del set, che sono all'inizio di
   `components/debug-cursors/debug-cursors.component.css`: i due numeri sono la punta e cambiano da disegno a disegno.
   Il percorso diventa `./assets/cursors/…`.
3. Solo per il topo, se si vogliono le impronte: copiare `components/mouse-tracks`, aggiungere `MouseTracksComponent`
   agli `imports` di `shell.component.ts` e `<app-mouse-tracks></app-mouse-tracks>` in fondo a `shell.component.html`.

## Rimettere l'interruttore per confrontarli

Sta in basso a sinistra, solo con il server locale e con un mouse.

1. Copiare tutto `archivio/cursori/src/` in `src/`, negli stessi percorsi.
2. In `src/app/layout/shell/shell.component.ts` importare `isDevMode` da `@angular/core` e `DebugCursorsComponent`,
   aggiungere il componente agli `imports` e questa proprietà:

```ts
/** Interruttore dei cursori di prova: solo con il server locale, il sito pubblicato non lo scarica nemmeno */
readonly debug = isDevMode();
```

3. In fondo a `shell.component.html`:

```html
@defer (when debug) {
  <app-debug-cursors></app-debug-cursors>
}
```

La scelta resta nel browser in `localStorage`, chiave `debug-cursors`.
