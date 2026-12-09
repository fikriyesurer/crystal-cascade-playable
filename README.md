# Crystal Cascade — Match-3 Playable Ad

A 45-second match-3 playable ad built with **Phaser 3 + TypeScript**, shipped as two A/B variants and exported for **8 ad networks** from a single codebase.

![Crystal Cascade gameplay](docs/preview.png)

**Play it in the browser:** [Variant A](https://fikriyesurer.github.io/crystal-cascade-playable/demo/variant-a.html) · [Variant B](https://fikriyesurer.github.io/crystal-cascade-playable/demo/variant-b.html)

---

## Highlights

- **Tutorial-first flow:** an animated hand shows the first move and comes back after 4 seconds of idle time.
- **Full match-3 logic:** runs of 3+, line-clear gems from a match of 4, a rainbow gem from a match of 5, chained specials, gravity and refill. The logic is pure TypeScript with unit tests.
- **Juice:** swap lift, pop and shockwave, line beams, gems flying to the goal counter, combo callouts and a confetti end card with a pulsing CTA.
- **Hard time cap:** the end card appears after the goal, after the last move, or after 45 seconds of play.
- **Responsive:** portrait and landscape layouts, safe areas, crisp rendering up to 2.5× DPR.
- **Small footprint:** a single self-contained HTML file with every image, font and sound inlined. Images are re-encoded to WebP at packaging time.

## A/B variants

| | Variant A | Variant B |
|---|---|---|
| Hook | "Match 4 to make a blast gem!" | "Match 5 for a rainbow gem!" |
| First move | Scripted 4-match: teaches the line gem | Scripted 5-match: big-win rainbow gem |
| Goal | 18 rubies in 10 moves | 24 rubies in 8 moves |
| CTA | PLAY NOW (green) | INSTALL FREE (orange) |

The variant is chosen at build time (`VARIANT=A|B`) and reported in analytics, so results can be compared per creative.

![A/B variants](docs/ab_variants.png)

## Ad network support

| Network | Format | CTA call | Size limit |
|---|---|---|---|
| AppLovin | single HTML (MRAID) | `mraid.open` | 5 MB |
| Unity Ads | single HTML (MRAID) | `mraid.open` | 5 MB |
| ironSource | single HTML (MRAID) | `mraid.open` | 5 MB |
| Google Ads (UAC) | ZIP + Exit API | `ExitApi.exit()` | 5 MB |
| Meta | single HTML | `FbPlayableAd.onCTAClick()` | 2 MB |
| Moloco | single HTML | `FbPlayableAd.onCTAClick()` | 5 MB |
| Mintegral | ZIP (`Name/Name.html`) | `window.install()` | 5 MB |
| TikTok / Pangle | ZIP + `config.json` | `window.openAppStore()` | 5 MB |

The **AdKit** layer (`adkit/`) handles the per-network CTA, the MRAID ready/viewable lifecycle, pause and resume, and Mintegral's `gameReady` / `gameEnd` hooks. If a network's file limit would be exceeded, the packager deflate-packs the largest scripts. This is how the Meta build stays under 2 MB.

## Analytics events

`load` · `start` · `first_interaction` · `swap` · `special_created` · `engagement` · `goal_complete` / `out_of_moves` · `end_card` · `cta_click` · `pause` / `resume` · `variant`

Events are sent as a `CustomEvent('adkit')` on `window` and also through `postMessage`, so any network or test harness can listen to them.

## Project structure

```
src/
  main.ts            game setup, DPR scaling, ad lifecycle
  config.ts          board size, levels, A/B variant data
  logic/board.ts     pure match-3 rules (runs, specials, gravity, hints)
  logic/board.test.ts
  scenes/GameScene.ts  rendering, animation, tutorial, end card
  audio/sfx.ts       WebAudio sound effects
  ads/adkit.ts       typed AdKit bridge with a dev fallback
adkit/               network layer injected at packaging time
tools/
  build.py           finished build for one network
  package.py         upload-ready packages for all networks
  netpack.py         WebP, network tags, script packing, ZIP layouts
  gen_art.py         vector source for the game art
qa/                  headless screenshot + auto-play checks
```

## Build

```bash
npm install
npm run dev               # local preview
npm test                  # board logic tests
npm run build             # typecheck + tests + both variants
python3 tools/package.py  # release/Variant_A|B/<network>/
```

Packaging needs Python 3 with Pillow.

![Landscape layout](docs/landscape.png)

## Credits

- Sound effects: Kenney, *Interface Sounds* and *UI Audio* (CC0)
- Font: Nunito by Vernon Adams (SIL Open Font License 1.1)

Code and art © 2026 Fikriye Sürer.
