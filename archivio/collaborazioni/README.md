# Collaborazioni in Home: le versioni messe da parte

In Home ci sono le bustine allineate (`src/app/components/pastel-pouch`). Qui ci sono le altre quattro provate,
complete e funzionanti. Questa cartella sta fuori da `src/`: non entra nella build e non arriva al browser.

| Versione | Componente | Tag | File collegati |
|---|---|---|---|
| Libro pop-up | `popup-book` | `app-popup-book` | `services/popup-stage.ts`, `assets/etichetta.svg` |
| Bustina di semi | `seed-packet` | `app-seed-packet` | `services/bouquet.ts`, `assets/etichetta.svg` |
| Bustina in velina | `glassine-sleeve` | `app-glassine-sleeve` | `services/sleeve-layout.ts` |
| Bustina del vecchio sito | `felt-pouch` | `app-felt-pouch` | `services/pouch-fan.ts`, caratteri qui sotto |

Tutte prendono gli stessi dati della bustina in uso (`figures`, `title`, `text`, `cta`) e gli stessi colori:

| | `--back` | `--front` | `--stitch` |
|---|---|---|---|
| Libro pop-up | pagina di fondo | copertina e pagina davanti | cucitura |
| Bustina di semi | bustina | fiori | cuciture |
| Bustina in velina | foglio dietro | velina | cucitura |
| Bustina del vecchio sito | dietro | tasca | cucitura |

## Rimetterne una

1. Copiare i suoi file da `archivio/collaborazioni/src/` a `src/`, negli stessi percorsi.
2. In `home.component.ts` importare il componente e aggiungerlo a `imports`.
3. In `home.component.html` sostituire `<app-pastel-pouch …>` con il suo tag, gli attributi restano uguali.
4. Aggiungere la classe della riga (`books` o `sleeves`) accanto a `shelf` e il suo CSS in fondo a `home.component.css`.
   La bustina del vecchio sito non ne ha bisogno: usa gli spazi di quella attuale.

```css
/* Libro pop-up e bustina di semi: class="shelf books" */
.books {
  --gap: clamp(8px, 1.8vw, 34px);
  justify-content: space-evenly;
  gap: 0;
  padding: 0 calc(var(--gutter) * 0.5);
}

.books .volume {
  width: calc(0.8 * min(620px, 62svh, (100% - var(--gap) * (var(--count) - 1)) / var(--count)));
}

/* Bustina in velina: class="shelf sleeves" */
.sleeves {
  --gap: clamp(8px, 3vw, 54px);
}

.sleeves .volume {
  width: min(620px, 62svh, (100% - var(--gap) * (var(--count) - 1)) / var(--count));
}

@media (max-width: 900px) {
  .books,
  .sleeves {
    gap: 36px;
  }

  .books .volume,
  .sleeves .volume {
    width: min(100%, 480px);
  }
}
```

### Solo per la bustina del vecchio sito

I suoi caratteri, in `src/index.html`:

```html
  <link href="https://fonts.googleapis.com/css2?family=Barriecito&family=Fredoka:wght@600&family=Quicksand&display=swap" rel="stylesheet">
```

Teneva i margini vuoti attorno alle sagome: in `collaborations` (`home.component.ts`) usare `cloudinaryResized`
anche per le figure con `hasBg === false`.

## Rimettere il selettore per confrontarle

Copiare anche `services/cover-trial.ts` (le voci sono lì), poi:

`home.component.ts`, dentro la classe:

```ts
  readonly cover = inject(CoverTrialService).cover;
```

`home.component.html`, al posto della riga delle bustine:

```html
  <div *ngFor="let row of rows()" class="shelf" [class.sleeves]="cover() === 'velina'"
    [class.books]="cover() === 'libro' || cover() === 'semi'" [style.--count]="row.length">
    <a *ngFor="let c of row" class="volume" [routerLink]="['/project', c.key]" [style.--back]="c.back"
      [style.--front]="c.front" [style.--stitch]="c.stitch" (click)="leaving.set(c.key)"
      [style.view-transition-name]="leaving() === c.key ? 'bustina' : null">
      @switch (cover()) {
        @case ('libro') {
          <app-popup-book [figures]="c.figures" [title]="c.title" [text]="c.shortText"
            [cta]="'EXPLORE_PROJECT' | translate"></app-popup-book>
        }
        @case ('semi') {
          <app-seed-packet [figures]="c.figures" [title]="c.title" [text]="c.shortText"
            [cta]="'EXPLORE_PROJECT' | translate"></app-seed-packet>
        }
        @case ('velina') {
          <app-glassine-sleeve [figures]="c.figures" [title]="c.title" [text]="c.shortText"
            [cta]="'EXPLORE_PROJECT' | translate"></app-glassine-sleeve>
        }
        @case ('vecchie') {
          <app-felt-pouch [figures]="c.figures" [title]="c.title" [text]="c.shortText"
            [cta]="'EXPLORE_PROJECT' | translate"></app-felt-pouch>
        }
        @default {
          <app-pastel-pouch [figures]="c.figures" [title]="c.title" [text]="c.shortText"
            [cta]="'EXPLORE_PROJECT' | translate"></app-pastel-pouch>
        }
      }
    </a>
  </div>
```

`navigation.component.ts`, dentro la classe:

```ts
  readonly trial = inject(CoverTrialService);
```

`navigation.component.html`, prima dell'icona di Instagram:

```html
    <div *ngIf="isHome()" class="trial" role="radiogroup" aria-label="Aspetto delle collaborazioni">
      <label *ngFor="let c of trial.covers">
        <input type="radio" name="prova" [checked]="trial.cover() === c.id" (change)="trial.cover.set(c.id)" />
        {{ c.label }}
      </label>
    </div>
```

`navigation.component.css`:

```css
.trial {
  position: fixed;
  top: 22px;
  right: calc(var(--gutter) + 148px);
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  /* sul telefono le voci vanno su due righe */
  max-width: calc(100vw - 2 * var(--gutter) - 148px);
  padding: 4px;
  border-radius: 22px;
  background: rgb(255 255 255 / 0.85);
  font-size: 1.0625rem;
  font-weight: 600;
}

.trial label {
  position: relative;
  padding: 5px 11px 6px;
  border-radius: 99px;
  line-height: 1.4;
  cursor: pointer;
}

.trial label:has(:checked) {
  background: var(--color-inchiostro);
  color: #fff;
}

.trial label:has(:focus-visible) {
  outline: 3px solid var(--color-inchiostro);
  outline-offset: 2px;
}

.trial input {
  position: absolute;
  opacity: 0;
}

@media (max-width: 380px) {
  .trial {
    font-size: 0.95rem;
  }

  .trial label {
    padding-inline: 6px;
  }
}
```
