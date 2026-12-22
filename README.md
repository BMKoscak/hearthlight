# Hearthlight

A quiet 3D Christmas Eve adventure for the browser, made with three.js and played with one hand.

The lights have blown off the great tree and scattered across a snowy valley. You have a lantern, a fox, and the whole night.

**Play:** https://thebenn.me/hearthlight/

A game by [The Benn](https://github.com/BMKoscak) and [Blind Dragon Studios](https://github.com/Blind-Dragon-Studios).

## What is in the valley

- Seven lost lights, each with its own small puzzle
- A Christmas train that loops the valley, tosses out presents, and comes when you ring for it
- Ten secrets. No spoilers here.
- A stag you can ride, once he trusts you
- The Long Run: a ten-gate sled race with medals
- Nutcracker bowling with giant snowballs you roll yourself
- A full day and night, with a moving sun and moon, about 22 minutes long
- A cabin you walk into, with real windows, a fire, an armchair and a bed to sleep until morning
- A village, a hot spring and a frozen waterfall
- 24 golden baubles that unlock outfits
- Gentle survival: wood, campfires, berry tea. Freeze and you wake up by the fire. You can also turn the cold off.

## Controls

| Left hand | Right hand | Does |
| --- | --- | --- |
| W A S D | Arrows | Walk and turn (tap W twice to keep walking) |
| Shift | Right Shift | Run, gallop |
| Space | Right Ctrl | Tap to hop, hold to sled |
| E | Enter | Gather, use, sit, ride, talk |
| F | . | Light or feed a fire, brew tea |
| Q | , | Ask the fox to lead |
| R | / | Throw a snowball |
| C | | Change outfit |
| T | | Skip ahead in the day |
| Esc | | Pause, graphics, sound |

Touch controls appear on phones.

## Run it locally

The game loads models and sounds, so it needs a web server:

```
npx serve .
```

## Code

The page loads `game.js`, which is the four files in `src/` joined in order:

- `src/b.js`: terrain, sky, materials, forest, the great tree, cabins
- `src/c.js`: characters, animals, particles, fires, the seven lights
- `src/e.js`: train, village, spring, grotto, sled run, physics, minigames, cabin interior
- `src/d.js`: sound and music, player, camera, HUD, saving, main loop

`src/a.html` is the page. After editing anything in `src/`, run `sh build.sh`.

Rendering is three.js, physics is cannon-es, both loaded from jsDelivr.

## Licence and credits

See [CREDITS.md](CREDITS.md) for every model and sound used and its licence.
