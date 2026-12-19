# Lanternfall

A medieval-fantasy trading card game for the phone browser, set in the original world of Caeldor.
Four factions, an 18-battle campaign, a deck builder, and booster packs earned by playing.
Stained-glass card art, heraldry, music and sound are all generated in the browser by code.

**Play:** https://mchoi95.github.io/lanternfall/

## Build

```bash
npm install
node tools/build.mjs        # writes dist/index.html (single self-contained file)
node tools/test-engine.mjs  # rules tests
node tools/sim.mjs          # balance simulation
```

## Credits

- Silhouettes: [game-icons.net](https://game-icons.net) by Lorc, Delapouite and contributors, CC BY 3.0 (see `assets/game-icons-license.txt`).
- Fonts: Cinzel & Cinzel Decorative (Natanael Gama), IM Fell English (Igino Marini), UnifrakturMaguntia (j. "mach" wust), SIL Open Font License.
- d3-delaunay (ISC).
