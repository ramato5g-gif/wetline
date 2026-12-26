# Wetline

Corse notturne sotto la pioggia, per Android e PC. Tutto il gioco è in `game/` (three.js, un solo file HTML finale); `android/` è il guscio a schermo intero che lo contiene.

Ogni push su `main` crea una release con l'APK per il telefono e il file HTML per il PC.

## Provare in locale

```
cd game
npm install
npm run build
```

Il risultato è `game/dist/WETLINE.html`: si apre con Chrome o Edge.

## Firma

La chiave viene creata alla prima build e conservata nella release in bozza `signing-key`. Non cancellarla e non pubblicarla: senza quella chiave gli aggiornamenti non si installano sopra la versione precedente.

## Crediti

- Modello base delle auto: "Car Concept" di Eric Chadwick e Darmstadt Graphics Group, dall'originale di Unity Fan, CC BY 4.0, modificato.
- Texture di mattoni e carbonio: progetto three.js. Ambiente HDR: Poly Haven, CC0.
- three.js: MIT. Barlow Condensed: OFL.
