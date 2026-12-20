# Lantern Courier — Night Canyon Flight

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/zalana28/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/zalana28/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Entry for the make.fun bounty: https://make.fun/bounty/best-flight-game-20261220-1200

You are the dusk courier for a river canyon town. Your cream-and-teal seaplane
carries a glowing lantern pod under each wing. Thread all eight lantern rings
up the winding river — past pine slopes, two stone bridges, a clock-tower town
and a north hamlet — then set her down gently on the buoy-marked landing lane
on the far lake. Centre each ring for up to 1,000 points; leftover fuel and an
undamaged hull pay bonuses at the end.

## How to play

Serve the game folder and open it in a desktop browser:

```sh
node serve.ts          # then open http://localhost:8080
```

Or open `game/index.html` from any static file server. The game is plain
static files with no network requests, no external assets and no build step.
Press **Enter** or click to fly. Follow the gold ring (the objective arrow and
minimap point the way), manage throttle through climbs and dives, and land on
the water lane between the lantern buoys after the last ring. Gentle water
touchdowns anywhere let you take off again; canyon rock and steep arrivals
damage the hull. Slow and nose-high stalls — drop the nose and add power.

## Controls

| Input | Action |
| --- | --- |
| A / D or Left / Right | Bank left / right (banking is what turns you) |
| Arrow Up / Arrow Down | Climb / dive |
| Mouse move | Steer: offset from centre banks and pitches |
| W / S or mouse wheel | Throttle up / down |
| Shift | Boost (burns extra fuel) |
| C | Cockpit / chase camera |
| P or Esc | Pause / resume |
| H | Help (pause card) |
| M | Mute / unmute |
| R | Restart the delivery |
| Enter / click | Start, take off again, or fly again after the end |

## Features

- Real flight model: throttle against drag, banked turns, climb/dive speed
  trading, stall with nose drop, fuel burn (boost included), hull damage,
  water skim, splashdown and crash states.
- Seeded dusk canyon world drawn entirely in canvas 2D: projected terrain
  mesh with banded rock walls, a winding river, start and finish lakes,
  720 pines, three settlements with lit windows and a clock tower, two
  lantern bridges, piers with moored boats, and bank lanterns throughout.
- Eight scored lantern rings at alternating heights, an objective arrow with
  distance, and a buoy landing lane finale with fuel/hull bonuses.
- Chase and cockpit cameras; the cockpit has five working gauges (airspeed,
  attitude, altitude, heading, fuel), a throttle quadrant and a yoke.
- HUD with compass tape, airspeed and altitude tapes, mission panel with ring
  pips, river minimap, throttle/fuel/hull bars, and stall/terrain/fuel
  warnings.
- Synthesised WebAudio: engine hum following throttle, wind with airspeed,
  ring chimes pitched by accuracy, splash, scrape, crash and fanfare. Silent
  until the first input; M mutes.
- Title, pause, landed, crashed and delivery-complete states, best score kept
  locally, and deterministic screenshot poses (`?shot=cover|cockpit|vista|finish`).

## Layout

- `main.ts` — Node 22 entry program: copies `game/` and `screenshots/` to
  `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via the
  vendored make.fun library.
- `vendor/makefun-game.ts` — the kit library, copied unchanged.
- `game/index.html` — the page; everything it loads lives under `game/`.
- `game/src/world.js` — seeded canyon, river, rings, town, trees, lanterns.
- `game/src/flight.js` — flight model, ring scoring, landing and crash rules.
- `game/src/render.js` — sky, terrain mesh, objects, rings, aircraft, cockpit.
- `game/src/hud.js` — tapes, compass, minimap, warnings and overlays.
- `game/src/audio.js` — synthesised engine, wind and event sounds.
- `game/src/main.js` — input, game states, main loop, screenshot poses.
- `screenshots/` — four real renders of the game (cover first by name).
- `serve.ts` — tiny local static server for `game/`.
- `shots.json` — the screenshot poses and filenames.
- `NOTES.md` — design and verification notes.
- `LICENSE` — MIT.
