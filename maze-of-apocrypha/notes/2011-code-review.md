# Review of the ~2011 JS prototype

The source is in `../original-2011-js/`. It's a top-down 2D canvas debug view of the generator, with WASD movement and arrow keys to turn ("will be mouse look!"). The user says it was written within a year of the DS original and keeps the spirit of the design.

**`scripts/map.js` is missing from the zip.** It defines `map`, `tempMap`, `mapSize` and `midTile`. The debug line prints `map[12][12]`, so `midTile` is probably 12 and `mapSize` 25 (the DS used 15×15). The draw distance is 7.

## How it works

**Tile codes** (walkable means `> 20`):

| Code | Meaning |
|---|---|
| `0` | wall / void |
| `21` | floor |
| `22` | an unbuilt branch stub, i.e. a corridor end waiting to be built |
| `23` | trigger tile (event / progress) |
| `24` | ghost-event tile; stepping on it at progress 1 drops progress back to 0 |

**Player state**

- **Position** is a tile-local offset from 0 to 1000 (`offsetMax`), with the player always in tile `[midTile][midTile]`.
- **Crossing into a new tile** shifts the whole map one tile (`shiftUp`/`Down`/`Left`/`Right` in `player.js`), and each shift calls `levelUpdate[progress]()`. Generation runs once per tile crossed.
- **`facing`** is in degrees. 0 is up (−y), and the left arrow increases it (turning left). The facing vector is `(-sin, -cos)`.

**Levels.** `levelUpdate[progress]` and `worldUpdate[progress]` are arrays with one function per progress level, so there's no giant if/then tree. Only levels 0 and 1 are written.

- **`levelUpdate00`** runs `endlessMazeBehind()` and `endlessMazeAhead()`. It also pattern-matches long hallways to place the ghost event (`23`/`24` tiles), and when you step on `23` it sets up the next corridor using the facing quadrant (`keyDir`).
- **`levelUpdate01`** builds the T with the ghost (`monster*` variables) running across it.

**Generation**

- **`endlessMazeAhead()`** doesn't look at facing. It checks 8 fixed slots, (±1, ±3) and (±3, ±1), for a `22` and builds a 4–6 tile corridor from it, plus 50/50 stubs at the far end. The slot's position decides which way the corridor goes.
- **`endlessMazeBehind()`** does use facing. If you're in a straight one-tile tunnel lined up with your facing quadrant, it wipes the whole half of the map behind you and builds a fresh 4-tile corridor with random stubs at its end. This runs on every step.
- **`isPlayerForward`** is set when the last movement key was W. Events in level 0 only fire when it's true, as a guard because the next-corridor setup uses facing.

**Small things**

- **`if(moved = true)`** in `playerUpdate` is an assignment, not a comparison. It's harmless, since collision just always runs.
- **`wallspace` is 50/1000,** which lets the player get within 0.05 of a tile from a wall. That's fine in 2D but too close for a first-person camera.

## Walking backward is an endless corridor (intended)

Press S, and you walk into the half of the map behind your facing. At every step, `endlessMazeBehind()` wipes the stubs you were approaching (now 3 tiles away) and rebuilds them 4 tiles away. `endlessMazeAhead()` only fires at exactly 3, so the junction never arrives and its branches reroll every step. **The user confirmed this is good and intended.**

## The sideways bug (extra corridors carving weird spaces)

The user hit this and stopped there: strafing could draw extra corridors outside the intended ones and carve odd spaces. It's always recoverable, and you have to work to make it happen.

### Tested headlessly

`../tools/sim-2011-generator.js` runs the real `levelgen.js`/`player.js`/`world.js` in Node with random key input. The ghost event is switched off so only the generator is tested, and a straight starting corridor stands in for the missing `map.js`. It ran 400 sessions × 3000 frames for each movement style, with seed 7:

| Movement | Sessions with a 2-wide open space |
|---|---|
| Forward + turn | 9 / 400 |
| Forward + back + turn | 10 / 400 |
| With strafing | 18 / 400 |

Every one of those spaces was created by `endlessMazeAhead()`; none came from `endlessMazeBehind()`.

**A typical case,** with the player at `@` facing down. Legend: `#` wall, `.` floor, `+` unbuilt stub.

```
before            after
########.#######  ########.#######
##.......#######  ##.......#######
##.#####@#######  ##.#####@#######
##.#####.#######  ##.#####.#######
##.#####.#######  ##.+####.#######
##.####+.+######  ##.............#
##.#############  ##.#############
##.+############  ##.+############
```

The T below the player builds its left branch straight into the old corridor on the left, and the new branch's `+` lands right beside it. The result is a 2-wide patch.

**With the ghost event switched back on** (`full` mode, 200 sessions each), it happens more often:

| Movement | Sessions with a 2-wide open space | Created by the generator | Created by the event code |
|---|---|---|---|
| Forward + turn | 27 / 200 | 9 | 18 |
| With strafing | 47 / 200 | 12 | 35 |

The event code is the ghost placement in `levelUpdate00` and the T built in `levelUpdate01`. It writes tiles at fixed offsets without checking what's there, so the same clearance check applies to it.

### Cause

1. **`endlessMazeAhead()` never checks whether the space is empty.** It writes floor over whatever is there.
2. **It relies on the behind-wipe to keep the map clean,** and the wipe only fires when you walk along a corridor while facing along it. With forward-only movement that always happens, because to leave a branch you have to turn around and walk out of it. Strafing lets you back out of a branch without ever facing back along it. Its leftover corridors stay on the map, and the next junction carves into them. That's most likely what the old corridor on the left in the example is.

It's recoverable because the next forward walk down a corridor wipes half the map.

### Fixes

- **Forget by sight and position, not facing.** Every step, erase anything that isn't in view and isn't the corridor you're standing in. Then backing out sideways leaves nothing behind.
- **Check before carving, as a safety net.** If a new corridor would overlap existing floor or run right beside it, shorten it or make that end a dead end.

## First-person view (three.js)

The user had a working three.js demo back in the day but couldn't get the first-person view right. The 2011 coordinates map straight onto three.js with no sign flips:

```js
// tile (i, j)  ->  three.js (x = i, z = j); tile i covers x in [i, i+1)
camera.position.set(midTile + xoffset / offsetMax, EYE_HEIGHT, midTile + yoffset / offsetMax);
camera.rotation.y = facing * Math.PI / 180;
// three.js forward after rotation.y = θ is (-sin θ, 0, -cos θ),
// the same as the 2011 (xVec, yVec) = (-sin, -cos). Left arrow (+facing) turns left.
```

**Likely trouble spots:**

- **The scrolling map.** At each tile crossing, the array shifts by one and the offset wraps back in the same frame. If the 3D walls aren't rebuilt in that exact frame, the view jumps by a tile. There are two clean ways around it:
  - **Rebuild the wall meshes whenever the map changes.** That's at most 625 tiles, so it's cheap with an `InstancedMesh`.
  - **Count the shifts** and place tiles at fixed world positions, so the meshes never move and only the camera does.
- **Walls.** Draw a box for every `0` tile that touches a walkable (`> 20`) tile, plus floor and ceiling planes. Trigger tiles already render as floor.
- **Clipping into walls.** Keep the player about 0.2 tiles from walls, or the camera will clip through them.
- **Short sight.** Use three.js fog in black, plus a light attached to the camera as a lantern.
- **Mouse look.** Use the browser's Pointer Lock feature and feed mouse movement into `facing`.
- **VR.** The headset controls the camera, so `facing` comes from the head's direction. The stick moves a container object (a "rig") that holds the camera.
