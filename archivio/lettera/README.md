# Lettera imbucata: le versioni 3D messe da parte

`prova-3d.html` si apre con un doppio clic, senza server. Contiene tre animazioni per l'invio del modulo in Contatti,
con una cassetta delle lettere americana costruita in 3D con il solo CSS:

1. **Di lato**: la cassetta spunta dal basso, la lettera fa un arco e si infila.
2. **Di fronte**: la lettera si tuffa nella bocca, poi la cassetta si volta.
3. **Al volo**: la lettera viene lanciata in aria e la cassetta la acchiappa saltando.

Scelta la 1, ma ridisegnata piatta per restare in linea con il sito: è `src/app/components/posted-letter`.

Nel file: `buildBox()` è la cassetta, `buildLetter()` la cartolina che si piega, `VERSIONI` i tre movimenti.
`warm()` serve solo al 3D: prepara la scena di nascosto, altrimenti la prima volta va a scatti.
