# Tintura al passaggio: messa da parte

Prima ogni opera tingeva la pagina quando ci si passava sopra con il mouse o scorrendo. Ora il sito ha un colore
unico (`--color-sfondo` in `src/styles.css`) e la tinta dell'opera resta solo nel dettaglio e nel viewer.
Questa cartella sta fuori da `src/`: non entra nella build e non arriva al browser.

Qui c'è `src/app/directives/dye.directive.ts`: `[appDye]="colore"` tinge la pagina quando l'elemento arriva a metà schermo.

## Rimetterla

1. Copiare la direttiva in `src/app/directives/` e aggiungere `DyeDirective` agli `imports` della pagina.
2. Mettere `[appDye]` sulle sezioni. `DyeService` ha ancora tutto quello che serve.

| Pagina | Dove | Colore |
|---|---|---|
| Home | `.hero` | `wall` dell'opera in primo piano nel leporello, dopo 150 ms |
| Home | `.about` | petalo |
| Galleria | `.row` | `row[0].wall` |
| Progetti personali | `.head`, `.project` | glicine, `p.back` |
| Profilo | `.intro`, i due `.block`, `.cta` | burro, salvia, cielo, pesca |
| Contatti | al caricamento | petalo |

Al passaggio del mouse, in Galleria (`work.wall`) e sulle collaborazioni del Profilo (`p.colors.back`):

```ts
paint(event: MouseEvent, color: string): void {
  if (matchMedia('(hover: hover)').matches) this.dye.drop(color, { x: event.clientX, y: event.clientY });
}
```

I pastelli sono `--color-petalo`, `--color-pesca`… in `src/styles.css`: `drop('var(--color-petalo)')`.
