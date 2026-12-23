<p align="center">
  <a href="https://thebenn.me/hearthlight/"><img src="docs/banner.jpg" alt="Hearthlight, a cozy 3D Christmas game: a traveller and a fox walk towards a giant lit Christmas tree beside a snowy log cabin at night" width="100%"></a>
</p>

<h1 align="center">Hearthlight: a cozy 3D Christmas game for the browser</h1>

<p align="center">
  A quiet Christmas Eve adventure made with three.js. Free, open source, and played with one hand.
</p>

<p align="center">
  <a href="https://thebenn.me/hearthlight/"><img src="https://img.shields.io/badge/Play_now-in_your_browser-ffb45e?style=for-the-badge&labelColor=0d1730" alt="Play Hearthlight now in your browser"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licence-GPL_v3-a8322c?style=for-the-badge&labelColor=0d1730" alt="Licence: GPL v3"></a>
  <a href="https://threejs.org"><img src="https://img.shields.io/badge/Made_with-three.js-3f7350?style=for-the-badge&labelColor=0d1730" alt="Made with three.js"></a>
</p>

<p align="center">
  <a href="#what-you-can-do">What you can do</a> ·
  <a href="#controls">Controls</a> ·
  <a href="#run-it-locally">Run it locally</a> ·
  <a href="#how-it-is-built">How it is built</a> ·
  <a href="#licence-and-credits">Licence</a>
</p>

---

The lights have blown off the great tree and scattered across a snowy valley. You have a lantern, a fox, and the whole night to bring them home.

There is no install, no account and nothing to buy. Open the page and step into the snow.

<table>
  <tr>
    <td width="50%"><img src="docs/train-trolley.jpg" alt="Hedgehog pushing a snack trolley through a train carriage past a squirrel and other animal passengers"><br><sub>"Anything from the trolley?"</sub></td>
    <td width="50%"><img src="docs/cabin.jpg" alt="Log cabin interior with a stone fireplace, stockings, a lit Christmas tree and a fox on the rug"><br><sub>Home, with the fire going.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/station.jpg" alt="Snowy village railway station at dusk with a brick station house, lamps and string lights"><br><sub>Little Hollow station.</sub></td>
    <td><img src="docs/fishing.jpg" alt="The traveller sitting on a stool, fishing through a hole in the ice"><br><sub>Gone fishing.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/aurora.jpg" alt="Green aurora over snowy mountains, with the traveller and the fox watching"><br><sub>A clear night.</sub></td>
    <td><img src="docs/train-conductor.jpg" alt="Badger conductor in a peaked cap walking down the aisle of the Christmas train"><br><sub>The conductor would like to see your ticket.</sub></td>
  </tr>
</table>

## What you can do

### Bring the lights home

Seven lights are missing, each with its own small puzzle. Every one you return lights another part of the tree.

### Ride the Christmas train

- Four stations, each with its own building, live departures board and platform bell
- Walk through both carriages while the valley goes past the windows
- Show your ticket to a badger, buy nothing from the hedgehog's trolley (it is all free), pour a cocoa
- Animals wait on the platforms, climb aboard and get off where they said they would
- An owl plays carols on the piano, and sometimes deer run alongside

### Help the neighbours

Eight small errands: a lost scarf, a ticking parcel, a snowman who wants a better nose. Each one brings something home for your cabin.

### Stay in

- Make cocoa, put a log on the fire, sink into the armchair, sleep until morning
- Play pairs against the fox, or pick up the guitar and play five chords with one hand
- Arrange what you have earned, change the rug, the tree lights or your outfit
- Change the record, or load a song of your own. It stays in your browser
- Open the journal: it keeps track of your evening and has room for a line of your own

### Go out

- Ride a stag, once he trusts you
- Race the Long Run, a ten-gate sled course with medals
- Fish through the ice and cook what you catch over a fire
- Take on three snowmen in a snowball fight
- Bowl at nutcrackers with giant snowballs you roll yourself
- Look through the telescope, soak in a hot spring, explore a village and a frozen waterfall
- Find 24 golden baubles and ten secrets

### Take pictures

Photo mode freezes the moment and lets you move the camera, pick a pose and a filter, and save the picture.

The sun and moon move through a full day in about 22 minutes. Some nights are clear, with an aurora. On others a storm comes in and the cabin is the place to be. Survival is gentle: gather wood, light campfires, brew berry tea. If you freeze, you wake up by the fire. You can also turn the cold off and just wander.

The game knows when Christmas is, too. Be in the valley at midnight on Christmas Eve, by your own clock.

## Controls

Every action sits under one hand, on either side of the keyboard.

| Left hand | Right hand | Does |
| :---: | :---: | --- |
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Arrows | Walk and turn. Tap forward twice to keep walking |
| <kbd>Shift</kbd> | Right <kbd>Shift</kbd> | Run, gallop |
| <kbd>Space</kbd> | Right <kbd>Ctrl</kbd> | Tap to hop, hold to sled, hop off the train |
| <kbd>E</kbd> | <kbd>Enter</kbd> | Use, gather, board, sit, talk |
| <kbd>F</kbd> | <kbd>.</kbd> | Light or feed a fire, brew tea |
| <kbd>Q</kbd> | <kbd>,</kbd> | Ask the fox to lead the way |
| <kbd>R</kbd> | <kbd>/</kbd> | Throw a snowball |
| <kbd>C</kbd> | | Change outfit |
| <kbd>T</kbd> | | Skip ahead in the day |
| <kbd>P</kbd> | | Photo mode |
| <kbd>M</kbd> | | Mute |
| <kbd>Esc</kbd> | | Pause, graphics and sound settings |

Controllers work: stick to walk, A to use, B to hop or sled, X to throw, Y for fire. Touch controls appear on phones and tablets.

**Running slowly?** Press <kbd>Esc</kbd> and lower the graphics. The game picks a level for your graphics card and adjusts the resolution as you play.

## Run it locally

You need a browser with WebGL 2. The game loads models and sounds, so it has to come from a web server rather than a double-clicked file:

```sh
git clone https://github.com/BMKoscak/hearthlight.git
cd hearthlight
npx serve .
```

## How it is built

Plain JavaScript with [three.js](https://threejs.org) for rendering and [cannon-es](https://github.com/pmndrs/cannon-es) for physics, both loaded from jsDelivr. No framework and no bundler.

`build.sh` joins the files in `src/` into `game.js`, in this order:

| File | What is in it |
| --- | --- |
| `src/b.js` | Terrain, sky, materials, forest, the great tree, cabins |
| `src/c.js` | Characters, animals, particles, fires, the seven lights |
| `src/e.js` | Train, station, village, spring, sled run, physics, cabin interior, secrets |
| `src/f.js` | Carriages, conductor, carols, cabin activities |
| `src/g.js` | Stations, travellers, errands, weather, fishing, photo mode, controller |
| `src/h.js` | Hands: reaching, holding and carrying |
| `src/d.js` | Sound, music, player, camera, HUD, saving, main loop |
| `src/a.html` | The page itself |

After changing anything in `src/`, run `sh build.sh` and reload.

A few parts worth reading if you make browser games: the arms reach for real objects with a small two-bone solver; trees far away are flat pictures of the real tree, taken once at start-up; the snow keeps footprints and sled tracks; and the piano and guitar score is written in code and played from recorded notes.

## Licence and credits

Hearthlight is free software under the [GNU General Public License v3.0 or later](LICENSE). You can play it, study it, change it and share it. If you share a changed version, it has to stay under the same licence with its source available.

The recorded sounds, animal and holiday models, fonts and libraries come from other people and keep their own licences (CC0, CC BY 4.0, MIT and SIL OFL). [CREDITS.md](CREDITS.md) lists every one.

A game by [The Benn](https://github.com/BMKoscak) and [Blind Dragon Studios](https://github.com/Blind-Dragon-Studios).
