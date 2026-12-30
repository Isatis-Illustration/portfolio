# Specifiche Backend & Contratto Dati per App Mobile (Portfolio Isabella Laurenzi)

Questo documento definisce il contratto dati JSON che il **Backend** (alimentato da un'**App Mobile** o CMS gestionale) deve inviare al Frontend Angular del portfolio.

> **Stato attuale:** contratto implementato nel backend (`cloudinary-backend`). Le interfacce TypeScript corrispondenti sono in `src/app/services/models/project.models.ts`. Il Frontend usa un solo endpoint aggregato, `GET /api/portfolio` (vedi §7), che restituisce in una chiamata gli stessi payload degli endpoint dedicati. Il Frontend non ha contenuti di riserva: Home e Progetti Personali mostrano un loader finché `/api/portfolio` non risponde, e la route `#/project/:id` si apre solo se il progetto esiste e ha almeno una slide (altrimenti si torna a Progetti Personali o alla Home).

---

## 1. Principi Generali

1. **Endpoint REST dedicati**: Il Frontend riceve payload JSON strutturati completi (`/api/projects/collaborations`, `/api/projects/personal`, `/api/gallery`), disponibili anche tutti insieme in `/api/portfolio`.
2. **Supporto Multilingua (IT / EN)**: Tutti i testi (titoli, descrizioni, badge, didascalie) possono essere inviati come oggetto bilingue `{ "it": "...", "en": "..." }` oppure come stringa singola.
3. **Colori in formato HEX**: Tutte le parti in feltro e le card interne accettano codici esadecimali validi (es. `#b7c8da`, `#f2c7d0`).
4. **Header Viewer (Titolo vs Foto/Logo)**: Nel lettore tavole (Project Viewer), se `headerImageUrl` è valorizzato, l'immagine sostituisce il titolo testuale; altrimenti viene mostrato `title`. Per "nessun logo" si può omettere il campo oppure inviare `null`. L'header del viewer non mostra altro (niente badge né descrizione).
5. **Galleria unificata**: Illustrazioni e Character Design sono stati unificati in un'unica griglia con ordinamento numerico crescente.
6. **Slug univoci globali**: Collaborazioni e Progetti Personali condividono la stessa route `#/project/:id`, quindi gli `id` devono essere univoci **tra entrambe le tipologie** (non solo all'interno della propria lista).

---

## 2. Tipologie Dati di Base

### LocalizedText
```typescript
type LocalizedText = {
  it: string;
  en: string;
} | string;
```
*Esempio bilingue:*
```json
{
  "it": "Slap-It",
  "en": "Slap-It"
}
```

---

## 3. Progetti Collaborazione (Home)

**Endpoint consigliato:** `GET /api/projects/collaborations`  
Rappresenta le collaborazioni in Home: una bustina per progetto, nei suoi colori, con le foto che si aprono a ventaglio, e il lettore a tutta pagina dedicato.

### Schema JSON Collaborazione
```json
{
  "id": "slap-it",
  "type": "collaboration",
  "title": {
    "it": "Slap-It",
    "en": "Slap-It"
  },
  "shortText": {
    "it": "Illustrazioni & character design",
    "en": "Illustrations & character design"
  },
  "colors": {
    "back": "#b7c8da",
    "front": "#f2c7d0",
    "stitch": "#fff9f4"
  },
  "previewImages": [
    {
      "id": 1,
      "url": "https://res.cloudinary.com/.../tavola1.png",
      "caption": {
        "it": "Personaggi Principali",
        "en": "Main Characters"
      },
      "hasBg": true,
      "order": 1
    },
    {
      "id": 2,
      "url": "https://res.cloudinary.com/.../adesivo.png",
      "caption": {
        "it": "Adesivo Sagomato",
        "en": "Die-cut Sticker"
      },
      "hasBg": false,
      "order": 2
    }
  ],
  "viewer": {
    "header": {
      "title": {
        "it": "Slap-It",
        "en": "Slap-It"
      },
      "headerImageUrl": "https://res.cloudinary.com/.../slap-it-logo.png"
    },
    "slides": [
      {
        "id": 101,
        "imageUrl": "https://res.cloudinary.com/.../slide_01.jpg",
        "title": {
          "it": "Tavola 1 — Panoramica sticker",
          "en": "Plate 1 — Sticker Overview"
        },
        "order": 1
      },
      {
        "id": 102,
        "imageUrl": "https://res.cloudinary.com/.../slide_02.jpg",
        "title": {
          "it": "Tavola 2 — Dettaglio personaggi",
          "en": "Plate 2 — Characters Detail"
        },
        "order": 2
      }
    ]
  },
  "order": 1,
  "visible": true
}
```

### Dettaglio Campi Collaborazione
| Campo | Tipo | Obbligatorio | Descrizione |
| :--- | :--- | :--- | :--- |
| `id` | `string` | Sì | Slug univoco usato nella URL di routing (`#/project/slap-it`). Caratteri minuscoli e trattini. |
| `type` | `"collaboration"` | Sì | Discriminatore tipologia progetto. |
| `title` | `LocalizedText` | Sì | Titolo sulla tasca della bustina. Meglio corto: oltre i 15 caratteri circa si rimpicciolisce, poi va su due righe. |
| `shortText` | `LocalizedText` | Sì | Sottotitolo breve sotto il titolo. |
| `colors.back` | `string` (HEX) | Sì | Dietro della bustina, alle spalle delle opere, e sfondo del viewer (es. `#b7c8da`). Nel viewer il testo sopra è indaco scuro: serve un colore chiaro. |
| `colors.front` | `string` (HEX) | Sì | Tasca davanti, da cui spuntano le opere (es. `#f2c7d0`). Anche qui il titolo è indaco scuro: serve un colore chiaro. |
| `colors.stitch`| `string` (HEX) | Sì | Cucitura a punti lungo la tasca. |
| `previewImages`| `Array` | Sì | Opere nella bustina (da 1 a **massimo 6**, eventuali immagini oltre la sesta vengono ignorate). Si dispongono da sole a ventaglio, intere, secondo quante sono e le loro proporzioni (`services/pastel-fan.ts`): più sono, più si rimpiccioliscono. |
| `previewImages[].id` | `number` o `string` | No | Identificativo dell'immagine (usato per il tracking del rendering). |
| `previewImages[].url` | `string` (URL) | Sì | URL diretta dell'immagine (Cloudinary o CDN). |
| `previewImages[].caption` | `LocalizedText` | No | Non usato dal sito: le figure sono decorative, il link al progetto si legge da titolo e sottotitolo. |
| `previewImages[].hasBg` | `boolean` | Sì | `true` = foto su cartoncino bianco; `false` = sagoma (PNG trasparente). I margini vuoti attorno alla sagoma vengono tolti da Cloudinary: non serve ritagliarla a filo. |
| `previewImages[].order` | `number` | Sì | Posizione nel ventaglio, da sinistra a destra (1, 2, 3...). |
| `viewer.header.title` | `LocalizedText` | Sì | Titolo testuale nel viewer (usato come fallback o attributo alt). |
| `viewer.header.headerImageUrl` | `string` (URL) o `null` | No | Se fornito, **sostituisce** il titolo testuale mostrando il logo/foto nell'header. |
| `viewer.slides` | `Array` | Sì | Sequenza delle tavole a tutta pagina da sfogliare verticalmente. |
| `viewer.slides[].id` | `number` o `string` | Sì | Identificativo univoco della tavola. |
| `viewer.slides[].imageUrl` | `string` (URL) | Sì | URL immagine ad alta risoluzione. |
| `viewer.slides[].hasBg` | `boolean` | No | `true` (default) = tavola su foglio bianco con ombra; `false` = immagine libera senza foglio (es. PNG trasparente). Dal context `bg` della tavola. |
| `viewer.slides[].title` | `LocalizedText` | No | Titolo della tavola, usato solo come testo alternativo (`alt`) dell'immagine: non viene mostrato a schermo. Il footer della tavola mostra solo "Tavola N". |
| `viewer.slides[].order` | `number` | Sì | Ordine di scorrimento verticale (1, 2, 3...). |
| `order` | `number` | Sì | Posizione tra le bustine della Home (1 per il primo, 2 per il secondo...). |
| `visible` | `boolean` | Sì | Se `false`, il progetto non viene mostrato sul sito. |

---

## 4. Progetti Personali

**Endpoint consigliato:** `GET /api/projects/personal`  
Rappresenta i progetti della pagina `/personal-projects`: ognuno è un libro illustrato che si apre sulla prima tavola, con il lettore a tutta pagina.

### Schema JSON Progetto Personale
```json
{
  "id": "piccolo-bosco",
  "type": "personal",
  "title": {
    "it": "Il Piccolo Bosco",
    "en": "The Little Forest"
  },
  "shortText": {
    "it": "Cartoline e studi di atmosfera dedicati ai piccoli abitanti di una foresta incantata.",
    "en": "Postcards and mood studies dedicated to the little inhabitants of an enchanted forest."
  },
  "badge": {
    "it": "Serie Illustrata",
    "en": "Illustrated Series"
  },
  "coverUrl": "https://res.cloudinary.com/.../cover_bosco.png",
  "colors": {
    "back": "#c3d3bd",
    "front": "#f4dfae",
    "stitch": "#fffaf2",
    "c1": "#f3d6dd",
    "c2": "#dce8f1",
    "c3": "#fbedd2"
  },
  "viewer": {
    "header": {
      "title": {
        "it": "Il Piccolo Bosco",
        "en": "The Little Forest"
      },
      "headerImageUrl": null
    },
    "slides": [
      {
        "id": 201,
        "imageUrl": "https://res.cloudinary.com/.../bosco_01.jpg",
        "title": {
          "it": "Il Piccolo Bosco — Atmosfera",
          "en": "The Little Forest — Mood"
        },
        "order": 1
      },
      {
        "id": 202,
        "imageUrl": "https://res.cloudinary.com/.../bosco_02.jpg",
        "title": {
          "it": "Il Piccolo Bosco — Dettagli",
          "en": "The Little Forest — Details"
        },
        "order": 2
      }
    ]
  },
  "order": 1,
  "visible": true
}
```

### Dettaglio Campi Progetto Personale
| Campo | Tipo | Obbligatorio | Descrizione |
| :--- | :--- | :--- | :--- |
| `id` | `string` | Sì | Slug univoco per routing URL (`#/project/piccolo-bosco`). |
| `type` | `"personal"` | Sì | Discriminatore tipologia progetto. |
| `title` | `LocalizedText` | Sì | Titolo accanto al libro. |
| `shortText` | `LocalizedText` | Sì | Descrizione sotto il titolo. |
| `badge` | `LocalizedText` | Sì | Etichetta pill (es. "Serie Illustrata", "Albo Illustrato", "Character Design"). |
| `coverUrl` | `string` (URL) | Sì | Immagine sulla copertina del libro, che ne prende le proporzioni (tra 0,74 e 1,3). |
| `coverHasBg` | `boolean` | No | `true` (default) = immagine con bordo bianco; `false` = immagine libera (es. PNG trasparente). Dal context `bg` della copertina. |
| `colors.back` | `string` (HEX) | Sì | Sfondo della pagina quando il progetto è al centro, e del viewer. |
| `colors.front` | `string` (HEX) | Sì | Copertina del libro: deve staccare da `back`. |
| `colors.stitch`| `string` (HEX) | Sì | Non usato dal sito (era il filo delle cuciture della bustina). |
| `colors.c1` | `string` (HEX) | Sì | Interno della copertina: primo colore dei pois. |
| `colors.c2` | `string` (HEX) | Sì | Interno della copertina: colore di fondo. |
| `colors.c3` | `string` (HEX) | Sì | Interno della copertina: secondo colore dei pois. |
| `viewer` | `Object` | Sì | Configurazione identica al Project Viewer delle Collaborazioni (header con solo titolo/logo, slides). |
| `order` | `number` | Sì | Ordinamento nella griglia dei Progetti Personali. |
| `visible` | `boolean` | Sì | Flag visibilità attivabile dall'app mobile. |

---

## 5. Galleria (Unificata)

**Endpoint consigliato:** `GET /api/gallery` (oppure endpoint Cloudinary esistente)  
La galleria espone in un unico flusso visivo tutte le illustrazioni e i character design. Ha bisogno solo dei campi base e dell'ordinamento.

### Schema JSON Item Galleria
```json
[
  {
    "id": 1,
    "imageUrl": "https://res.cloudinary.com/.../artwork_01.jpg",
    "title": {
      "it": "Festa d'autunno",
      "en": "Autumn Festival"
    },
    "description": {
      "it": "Studio colore e texture a pastello digitale",
      "en": "Color and texture study in digital pastel"
    },
    "category": "illustration",
    "order": 1,
    "leporello": 3,
    "isGif": false,
    "visible": true
  },
  {
    "id": 2,
    "imageUrl": "https://res.cloudinary.com/.../character_01.gif",
    "title": {
      "it": "Folletto del muschio",
      "en": "Moss Pixie"
    },
    "description": {
      "it": "Animazione ciclo camminata",
      "en": "Walk cycle animation"
    },
    "category": "character",
    "order": 2,
    "isGif": true,
    "visible": true
  }
]
```

### Dettaglio Campi Galleria
| Campo | Tipo | Obbligatorio | Descrizione |
| :--- | :--- | :--- | :--- |
| `id` | `number` o `string` | Sì | Identificativo univoco dell'opera. |
| `imageUrl` | `string` (URL) | Sì | URL diretta immagine o GIF ad alta risoluzione. |
| `title` | `LocalizedText` | Sì | Titolo dell'opera. |
| `description` | `LocalizedText` | No | Descrizione o tecnica artistica. |
| `category` | `string` | No | Categoria d'origine (`"illustration"`, `"character"`). Se assente vale `"illustration"`. La Galleria mostra **solo** gli elementi di queste due categorie. |
| `order` | `number` | Sì | Posizione sequenziale nell'elenco della Galleria (ordinamento crescente). |
| `leporello` | `number` | No | Pagina nel leporello della Home (ordinamento crescente). Assente se l'opera non è stata scelta dall'app. |
| `isGif` | `boolean` | No | Se `true`, abilita eventuale ottimizzazione animazioni GIF. |
| `visible` | `boolean` | No | Se `false`, l'opera non viene mostrata. Le opere oscurate dall'app (context `hidden=1`) sono già escluse dal BE, che invia sempre `true`. |

---

## 6. Riepilogo Regole di Layout nel Frontend

Per aiutare lo sviluppo dell'App Mobile o del Backend, ecco come il Frontend reagisce al numero di elementi inviati:

1. **Home e Progetti Personali**:
   - **Collaborazioni (Home)**: bustine affiancate, fino a 3 per riga (4 diventano 2+2); una sopra l'altra sotto i 900px. Si aprono al passaggio del mouse; senza mouse si aprono da sole scorrendo. Senza collaborazioni la sezione sparisce.
   - **Progetti Personali**: un libro per riga, alternando il lato del testo.
   - **Leporello (Home)**: usa le opere con `leporello`, in quell'ordine e di qualsiasi categoria: da telefono tutte, da computer quante ne entrano intere nello schermo (almeno le prime 9). Con meno di 3 opere scelte lo compone il sito: le prime illustrazioni della Galleria con proporzioni vicine a 4:5, per non tagliarle, da 7 a 13 secondo lo schermo.
2. **Galleria**:
   - Righe a tutta larghezza con opere della stessa altezza, mai tagliate: 2 e 3 per riga alternate da 1000px, 2 da 620px, 1 e 2 alternate su telefono.
   - L'ordine (`order` crescente) si legge da sinistra a destra, riga per riga.
3. **Project Viewer**:
   - Lo scorrimento verticale snap rileva automaticamente il numero di `slides` inviate.
   - La scrollbar personalizzata con l'indicatore a goccia ricalcola proporzioni, altezza e tappe in tempo reale.

---

## 7. Endpoint aggregato e origine dei dati

**Endpoint usato dal Frontend:** `GET /api/portfolio`

```json
{
  "collaborations": [ /* CollaborationProject[] (§3) */ ],
  "personal": [ /* PersonalProjectModel[] (§4) */ ],
  "gallery": [ /* GalleryItemModel[] (§5) */ ],
  "profile": { "url": "...", "public_id": "...", "context": { "nick": "...", "...": "..." } }
}
```

- Una sola lettura Cloudinary per tutto il sito; la risposta è in cache sulla CDN Vercel (`s-maxage=60, stale-while-revalidate=300`), quindi una modifica fatta dall'app può impiegare qualche minuto a comparire.
- Il BE restituisce solo i progetti **visibili e completi**, già ordinati per `order`. Un progetto è completo se ha:
  - titolo in italiano **e** in inglese;
  - almeno una tavola (`viewer.slides`);
  - progetti personali: l'immagine di copertina (`role=cover`; non c'è più il ripiego sulla prima tavola);
  - collaborazioni: almeno una foto nella bustina (`previewImages`);
  - la traduzione di ogni testo compilato: `shortText`, `badge`, titolo dell'header del viewer, didascalie delle foto della bustina e titoli delle tavole. Un testo scritto in una sola lingua blocca la pubblicazione.

  La regola è `projectIssues()` in `cloudinary-backend/lib/projects.js` (copia nell'uploader in `services/project-issues.ts`, che mostra cosa manca). Il Frontend ripete un controllo strutturale (`ContentService.isPublishable`: titolo, tavole, copertina/foto della bustina) e non apre il viewer per progetti non mostrabili.
- `profile` è l'immagine Cloudinary con `caption = "user"` (stesso formato di prima), oppure `null`.

**Origine dei dati (tutto su Cloudinary):**

| Dato | Dove è salvato | Come si imposta dall'app |
| :--- | :--- | :--- |
| Titoli, `shortText`, `badge`, colori, header viewer, `order`, `visible` del progetto | File raw `portfolio/_config/projects.json` | Tab "Progetti" |
| Tavole del viewer (`viewer.slides`) | Immagini con context `project=<id>`, `role=slide`; ordine da `position`; `bg=1/0` per `hasBg` | Upload/modifica immagine → Destinazione "Progetto", ruolo "Tavola" |
| Anteprime a ventaglio (`previewImages`) | Immagini del progetto con `prev=1..6` (`role=slide` o `role=preview`), `bg=1/0` per `hasBg` | Striscia "Foto della bustina" nel progetto (aggiunta, riordino con drag, rimozione) oppure campi "Posizione nel ventaglio" + "Cornice polaroid" dell'immagine (solo collaborazioni) |
| `coverUrl` / `coverHasBg` (progetti personali) | Immagine con `role=cover` (`bg=1/0` per `coverHasBg`); se manca si usa la prima tavola | Ruolo "Copertina bustina" |
| `viewer.header.headerImageUrl` | Immagine con `role=logo`; se manca vale `null` | Ruolo "Logo header viewer" |
| Galleria | Immagini senza `project`, `type=i` (illustration) o `type=c` (character); ordine da `position`; `hidden=1` = oscurata (esclusa) | Tab Galleria / Upload; occhio sulla card o "Nascosta sul sito" per oscurarla |
| `leporello` (pagina nel libro della Home) | Immagini della galleria con `lep=1..12` | Tab Leporello |
| Testi delle immagini | `caption`/`alt` (IT) e `caption_en`/`alt_en` (EN, facoltativi) | Campi Title/Description IT e EN |

Se il testo EN manca o è uguale all'IT, il BE invia una stringa singola invece dell'oggetto `{ it, en }`.
