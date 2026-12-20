# Notes — Lantern Courier

## Concept

A lantern-lit dusk courier run instead of a generic plane over flat ground:
a seaplane with glowing cargo pods threads eight lantern rings up a winding
river canyon (pine slopes, banded rock walls, bridges, a clock-tower town),
then lands on a buoy-marked water lane. The fantasy makes the objectives,
the landing and the art direction one idea.

## Implementation choices

- Plain canvas 2D with a small hand-written 3D projection: a pre-built
  terrain mesh (about 4,300 quads) is projected per frame and painter-sorted,
  with distance fog toward the dusk horizon. Buildings, trees, lanterns,
  bridges and rings are projected the same way, so chase and cockpit views
  share one world.
- The aircraft, cockpit gauges and HUD are vector-drawn in code; there are
  no image, font or sound assets and no network requests. All sound is
  synthesised with WebAudio after the first user gesture.
- The world is deterministic from a seed (`?seed=` overrides), so the
  screenshot poses (`?shot=cover|cockpit|vista|finish`, listed in
  `shots.json`) render the same scene every time. Screenshots are real
  headless-Chromium renders of those poses at 1280x720, unedited.
- Flight model notes: banking turns the aircraft (turn rate falls with
  speed), pitch trades against speed, thrust fights quadratic drag, and
  below stall speed the nose drops until speed recovers. Fuel and hull turn
  the route into decisions: boost and detours cost fuel, rock and steep
  water arrivals cost hull, and both pay bonuses on a clean delivery.

## Verification done by the maker

- Served `game/` with `node serve.ts` and loaded it in headless Chromium:
  no console errors or page errors on any screenshot pose or in play.
- Scripted play test: Enter starts the flight; holding D + ArrowUp + W banks,
  climbs and raises throttle; mouse movement steers; C switches to cockpit;
  P pauses. State was read back from the running game to confirm movement.
- Each of the four screenshots was inspected visually; overlaps found in the
  first pass (cockpit HUD panels over gauges, ring label behind the centre
  pillar) were fixed and the shots retaken.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` run locally to confirm the entry
  program copies `game/` and `screenshots/` and writes `dossier.json`.
