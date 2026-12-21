# Maze of Apocrypha — remake design notes

A feel-first web remake of a Nintendo DS homebrew game made in 2010 (libnds + devkitPro). The DS source code is lost. What survives: the ROM, a ~2011 JavaScript prototype (in `original-2011-js/`), and the designer's memory of the feel, which is "perfectly preserved."

These notes come out of a brainstorming chat in December 2026. Nothing has been built yet. Sections are marked as either **the user's goals and decisions** or **proposals from brainstorming** (ideas not yet confirmed).

---

## Goals (the user's)

- **A remake, not a port.** The purpose is to drop the barrier to entry, from "find a DS emulator" to "open a web page." The game isn't trying to compete in today's crowded spooky-indie / warped-space market. (The original won $150 in the Drunken Coders winter competition game jam.)
- **The feel is everything.** The exact gimmicks and the exact maze algorithm can be approximations.
- **Control scope:**
  - Desktop: WASD + mouse look.
  - Meta Quest 3 (WebXR): head look + analog stick.
  - The DS original had only forward, rotate left and rotate right. Adding strafing and mouse look to the maze algorithm "was too much back then."
- **The 2011 JS keeps the spirit of the original design.** Everything is a tile, and many tiles render like normal floor but act as triggers. It was written within a year of the DS version.

## Decisions (the user's)

- **Walking backward into an endless corridor is intended.** The junction you're backing toward never arrives, and its branches reroll every step. Keep it.
- **Approximation is fine** for both the generator and the gimmicks.
- **Next step:** build the project in a new chat, starting from these notes.

### Added 2026-12-21

- **Desktop is a full version, not a fallback.** It must be fully playable with no compromise:
  standard WASD + mouse look. Any gimmick that only works in VR is cut or replaced with a
  keyboard-and-mouse gimmick. The two versions don't need identical gimmicks.
- **The game detects the input and adapts.** It shows and sends content to suit desktop or VR
  (which gimmicks run, how narration appears, which prompts and controls it describes).
- **Narration is held in your hands in VR.** On the DS, the top screen was the 3D view and the
  bottom screen was narration. In VR, one hand holds the light source and the other holds the
  text: a **flashlight and a notebook** with the story in it.
  - *Stretch goal:* more pairs, such as **torch and parchment**, **lantern and journal**, or a
    **cellphone** that is both the light and the text in one hand.
- **Death and respawn.** In the original you could die in various places. Here, on respawn
  you're a different person in the maze, who could be from any era, always chasing the same
  legend and always ending the same way.

---

## The feel (the core)

- You exist at the center of a 15×15 tile grid. Every step generates the surrounding maze as you move. **The maze doesn't exist behind you.**
- **Progress isn't about finding your way.** A progress integer ticks up, and gimmicks bump it.
- **View distance was SHORT.**
- **You can move inside a tile** (a sub-tile x/y offset), which made it feel like an actual 3D space rather than a grid.
- **The opening:** you start outside, walk in, and reach a dead end. Turning around starts the generation. The user loved this because there's no question the maze is cheating: you know you made zero turns, so the outside should be straight back, and it isn't.

## Original algorithm (DS)

- **Ahead:** a corridor of random length 4–6. At its end there's an independent 50/50 roll for a left turn and a 50/50 roll for a right turn, giving a left, a right, a T or a dead end.
- **Branches:** within a knight's move of the corner, the corner generates the next corridor, with its own random length and branches. In the 2011 JS this fires when a branch stub sits at (±1, ±3) or (±3, ±1) from the player.
- **Behind:** a straight line back. Turning around does the same T-intersection construction.

## Original gimmicks (the exact ones are optional)

1. **Bell and ghost.** Walking down a corridor, you hear a bell chime (progress +1). Turn around and walk forward, and you see a ghost cross a T intersection, left or right. Follow it down 3 passages and you end up trapped in a single-tile square. Tapping the touchscreen raises progress and fades the wall you're staring at into a corridor.
2. **Three-exit room.** Every exit leads back to the same room. To get out, look down each exit, then go through the last one you looked down (in any order).
3. **Pitch black.** Turn to a certain angle and walk forward, using audio cues.
4. **Illuminated path.** You have to walk *outside* the lit area.
5. **Flashing corridor.** Walk a certain distance, but only while it's light, never while it's dark.

**A pattern worth reusing:** every gimmick breaks a normal assumption. What's behind you is where you came from. A door leads out. You need light to find your way. Light marks the safe path. Moving forward means progress. Asking "which assumption does this break?" is a good way to come up with new gimmicks.

---

## Proposals from brainstorming (not yet confirmed)

### The core rule: a cell can only change when the player can't see it

Free look means the camera can point anywhere at any time. Forward + 90° turns used to guarantee what you could see; now the game has to work it out.

- **Check sight from the eye, not the cell.** Use the head position in VR, which can drift inside the cell. Trace grid line of sight (walls block it), then clip it to the view cone plus a margin. In VR, cover both eyes.
- **When unsure, lock the cell.** Locking a cell that wasn't really visible costs nothing; changing a visible one breaks the spell.
- **Never change the player's own cell** or a wall they're pressed against.
- **In one-tile-wide corridors this is simple.** The only way to see a corridor end is to look down the corridor at it. The 2011 `inTunnelX`/`inTunnelY` checks were already doing this without saying so.
- **Changes happen when you step into a new tile.** The 2011 map-shifting functions already run the generator at exactly that moment. So standing still and looking around never changes anything, but moving does.
- **Darkness or fog closes in before 7 cells,** so no one ever sees the edge of the grid. Shorter is scarier, and it also keeps fewer cells locked.
- **The one exception is the touch.** The only time the maze changes in front of you is when you make it happen. That's a good rule for every new gimmick.

### Keep three directions separate

The 2011 code uses facing for everything. On the DS, facing, movement and the corridor's direction were always the same, so it didn't matter. Free movement separates them:

- **The corridor's direction** decides structure: where its two ends are.
- **Movement** decides which end you're heading toward.
- **Facing** decides only what you can see.

### Generator rules, built on the 2011 code

- **Both ends of the current corridor are `22` stubs** (unbuilt ends). Drop the half-map wipe.
- **An end gets built when you're within 3 tiles of it,** from either direction ("within 3," not "exactly 3"). Otherwise this is the existing `endlessMazeAhead()` logic.
- **An end that's out of view resets on each step:** it goes back to an unbuilt stub 4–6 tiles away, and whatever lay beyond it is erased. Walking forward, the end behind you rerolls every step, as on the DS. Backing up blind never reaches the junction, which is the intended endless backward corridor.
- **Anything that isn't in view and isn't your current corridor gets erased each step.** This is the fix for the sideways bug (see `notes/2011-code-review.md`).
- **Safety net:** if a new corridor would overlap existing floor or run right beside it, shorten it or make that end a dead end. Gimmicks that place their own tiles need the same check. In the 2011 code, the ghost event carved 2-wide spaces more often than the generator did.
- **Events check which end you're heading toward instead of facing.** This replaces `isPlayerForward`.

### How much does it forget? (the main knob for the feel)

With mouse look, glancing back costs nothing. If the corridor behind is always different, players learn the rule quickly, and it stops being uncanny and becomes a mechanic. The options:

- **Always rewrite.** True to the DS, but it may get predictable.
- **Rewrite sometimes.** Occasionally it's the same corridor, so you can never be sure.
- **Drift slowly.** Change one or two unseen cells per step, so the way back is *almost* right. This might be the most haunting.

### The opening needs the way out held in place

Some players will glance over their shoulder while walking in. If the exit rerolled the first time they looked away, the "zero turns" proof would fall apart before the dead end. So keep the way out fixed until they reach the dead end, then let it reroll the first time it's out of view. The player may have checked it with their own eyes seconds earlier, which makes the moment stronger than on the DS.

### Gimmicks as scripts that ask the generator for specific cells

Each gimmick runs in stages: **setup → reveal → lead → trap → payoff**. Using the bell and ghost as the example:

- **Setup:** the bell rings, and the gimmick asks for a T intersection a few cells behind you, out of sight.
- **Reveal:** free look has no single "turn around" moment, so the ghost starts crossing when the T's cells come into view. The visibility check doubles as the trigger.
- **Lead:** the generator places the ghost's next turn ahead of you, three times.
- **Trap:** the gimmick asks for walls on all four sides of the last cell. No special code is needed to close it: the entrance stays open while the player watches it and seals the moment they look away, which is creepier than an instant close.
- **Payoff:** the touch fades the wall into a corridor, and progress goes up by one.

### Desktop

- **The crosshair** marks exactly which wall you're staring at, so the touch becomes a mouse click.
- **Positional audio on headphones** makes the bell convincingly come from behind you.
- **Mouse look** uses the browser's Pointer Lock feature, feeding mouse movement into `facing`. Keep `facing` as the one source of truth.

### Quest 3

- **Comfort.** Smooth stick movement makes many people queasy. The standard fix is a vignette that darkens the edges of your view while you move, and here it doubles as atmosphere: the dark closes in whenever you walk. Offer snap or smooth turning on the stick; head look always works.
- **Walls.** If the player leans their head into a wall, fade to black. That's the usual fix, and it suits the mood.
- **The touch.** "Staring at a wall" becomes where your head is pointing. The touch could be a trigger press, or literally reaching out and touching the wall with the controller.
- **Head-tracked spatial audio** makes the pitch-black gimmick ("turn until the sound is straight ahead") feel natural.
- **Corridor width and scale** matter more in VR. Narrow might be claustrophobic in exactly the right way; test it.

### Gimmicks with free movement

- **Three-exit room.** "Looking down an exit" needs a definition, or one quick mouse sweep counts all three. Something like holding the crosshair or your gaze on each exit for a moment. Also, because space doesn't persist, a corridor could show the room at *both* ends at once. Either hide that with a bend or show it on purpose.
- **Walk outside the light.** Smooth movement makes this work better than on the DS. It needs a room-sized open floor rather than one-tile corridors.
- **Walk only while it's light.** Count distance from the stick or keys, not head movement, or VR players' natural swaying will count as walking in the dark. Keep the flashing slow or use fades: rapid strobing can trigger seizures, and it's worse in a headset. A common guideline is no more than three flashes per second.

### Added 2026-12-21, later

- **Two modes.** A **classic mode** that captures the original gimmicks, and a **reimagined mode**
  with updated ones (where the desktop/VR differences and the new ideas above live).
- **Original assets.** The owner is extracting the original textures and audio from the ROM.
  New 3D meshes will be built, inspired by them. From memory, the textures were one big sheet of
  equal-sized tiles (which probably suited the DS's video memory): title text, floor, wall,
  ceiling, snow ground, snowflakes, ghost, chest, tree. **Confirmed from the ROM:** the sheet
  is eight 64×64 textures (monster, wall, tree, snow-flakes / ceiling, floor, treasure, snow);
  the title text is a separate 128×128 texture. See `original-assets/README.md`.
- **The original script.** The owner is also getting the script: the narration for every
  original gimmick, with escalating hints. At least two levels, a subtle hint and the direct
  answer, maybe an intermediate clue between them. **Confirmed from the ROM:** three hints
  per section (subtle, closer, outright), after a story passage from a narrator who watches
  The Maze from outside. All of it is in `original-assets/script.md`.
- **What the original script adds to the plans above** (observations, not decisions):
  - **The ending already fits the respawns.** The narrator met "a man who escaped The Maze. He
    told me the story... As he lay dying at its door." Every new person, from any era, can end
    the same way: out, and dying at the door, with the story passed on.
  - **The narrator is the notebook's voice** in both modes: an outsider warning you off. In the
    reimagined mode, each era could have its own watcher, or the same one, who never ages.
  - **The three hints per section** map straight onto escalating hints in the held notebook
    (and on desktop): ask for a hint, get the next one.
  - **The 2010 sections** were: the bell and the shadow; trapped in one tile; the tunnel of
    lies; the three-exit room; pitch black (follow the bells); the snowy darkness (avoid the
    snow); the Path (don't follow it); the changing light (only move in the light); and the red
    section (hide from the monster in a cubby, choose the exit on its side, open the chest, walk
    to the light while something attacks you). That last one, and the snow, aren't in the
    gimmick list at the top of these notes.
  - **The respawn messages already exist.** "The shadow hungers." / "The shadow will protect
    the way." / "The shadows will not allow you to pass." scrolled in after the monster got you
    in the later stages. They're natural lines for the moment you wake as someone new.
  - **The red death filter was the snow texture tinted red,** reused because memory ran out.
    It was main memory: the sound bank alone was 2 MB of the DS's 4 MB (see
    `original-assets/README.md`). The web version has no such limit, but the look is worth
    keeping in classic mode.
  - **The skater from "project vandal"** turned up in the ROM: 99 frames of animation, no
    texture (`original-assets/models/`). A hooded walker with an idle, a glide and a kick could
    be one of the people in the Maze, or the shadow's shape in a new form.

### The light and the text (proposals for the 2026-12-21 decisions)

- **The era picks the pair.** Each respawn's person comes from an era, and the era decides what
  they carry: torch and parchment (medieval), lantern and journal (Victorian), flashlight and
  notebook (the 1980s), cellphone (today). The stretch goal and the respawn idea become one
  feature, and the first glance at your hands tells you who you are this time.
- **The light is the lantern from the tech notes,** but held: a spotlight from the hand in VR,
  so where you point it is a choice separate from where you look. On desktop it follows the
  view (a held item drawn low in one corner), or lags slightly behind the mouse for weight.
- **Desktop narration:** the held text is drawn in first person too, low on screen. Raise it
  with a key or the right mouse button to read; new text gives a cue (a page rustle, a
  phone buzz) so you know to look. Reading means lowering your view of the maze, which is the
  DS's two screens turned into a choice.
- **VR narration:** raise the notebook hand to read. It's a canvas texture on a page that turns,
  readable at arm's length. New text gets the same cue, plus a small haptic buzz.
- **Same story, different voice.** The legend's narration is the same beats each life, but
  written in the voice and medium of each era (a scrawl on parchment, a diary entry, a text
  message), and earlier lives can leave traces: the previous person's notebook on the floor.
- **Gimmicks by input:** where a gimmick leans on VR (reaching out to touch a wall, head-tracked
  audio, leaning, swaying), the desktop version gets its own: a click on the crosshaired wall,
  headphone audio steered by mouse turn, holding still with the mouse released, and so on.
  Every gimmick is written with both versions in mind from the start.

### Tech direction

- **three.js, with WebXR for the Quest.** The user had a working three.js demo back in the day but couldn't get the first-person view right.
- **The 2011 coordinates map straight onto three.js with no sign flips.** The mapping and the usual first-person problems are in `notes/2011-code-review.md`.

---

## Open questions

- **Which forgetting mode:** always rewrite, rewrite sometimes, or drift slowly?
- **Walking toward an unseen end.** Backing up blind is meant to be endless. Should walking *forward* while looking at a side wall also make the corridor ahead keep rerolling? Under the rules above it would. One alternative is to reset only ends you're moving away from or backing toward.
- **The three-exit room:** how long a look counts as "looking down" an exit.
- **VR scale:** corridor width and ceiling height.
- **The progress integer:** does it lead to an ending, or does it just climb?
- **Deaths:** where can you die, and what is "ending the same way" (the legend's ending, reached
  by every person, or every life ending in the same place)?
- **Which gimmicks to bring back first,** and which new ones to invent using the "break an assumption" pattern.
