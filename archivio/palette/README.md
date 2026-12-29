# Palette di debug: messa da parte

Un pulsante "Colori" in basso a sinistra che cambia dal vivo i colori del sito (sfondo, collaborazioni, motivo, testi,
linguette), uno per il tema chiaro e uno per lo scuro. "Copia i valori" dà le righe da incollare in `src/styles.css`.
I colori sono stati scelti, quindi non serve più. Questa cartella sta fuori da `src/`: non entra nella build.

## Rimetterla

1. Copiare `src/app/components/debug-palette/` negli stessi percorsi di `src/`.
2. In `src/app/layout/shell/shell.component.ts` importare `isDevMode` da `@angular/core` e `DebugPaletteComponent`,
   aggiungere il componente agli `imports` e questa proprietà:

```ts
/** Palette per provare i colori: solo con il server locale, il sito pubblicato non la scarica nemmeno */
readonly debug = isDevMode();
```

3. In fondo a `shell.component.html`:

```html
@defer (when debug) {
  <app-debug-palette></app-debug-palette>
}
```

I nomi delle variabili nelle combinazioni vanno scritti per intero, altrimenti Tailwind le toglie dal CSS.
Le scelte restano nel browser in `localStorage`, chiavi `debug-palette` e `debug-palette-dark`.
