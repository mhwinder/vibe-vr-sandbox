# TODO

The running list for the sandbox: chores, bugs, things to check on the Quest, and ideas.
It outlives the step-by-step list in [PLANNING.md](PLANNING.md), which is being retired.
Tick things off or delete them when they're done.

Tags: **[You]** needs you (Dreamhost, the headset, GitHub settings). **[Claude]** is code work.

## Chores

- [ ] **[You]** Upload the fixed `javascript/animated_bg.js` from the chery-winder.com repo to
      Dreamhost, so the live site gets the fix too (it throws an `appendChild` error on load
      and stacks animation loops on resize; the Pages copy already has the fix).
- [ ] *Optional:* **[Claude]** A GitHub Action in the chery-winder.com repo that uploads the
      site to Dreamhost on every push, so the repo is the one place you edit and chores like
      the one above go away. Needs the Dreamhost SFTP details stored as GitHub secrets **[You]**.

## Bugs

- [ ] **Black screen after switching pages** (maybe after hitting back); a page reload fixed it.
      Likely cause, fixed on 2026-12-17: leaving VR (a Launch, another site, a download) fades
      to black, ends the session and changes the page address, and nothing faded back in. If
      you came back to the engine (the browser restores the page as you left it) or the link
      didn't leave the page (a download), the screen stayed black. Now the fade lifts when the
      page is shown again, 1.5 s after an exit that didn't leave, and whenever VR starts; and
      a page that fails to show reports the error instead of leaving everything faded out.
      **[You]** Watch for it on the Quest. If it happens again, note the last two or three
      things you did (which page, which button) and whether the scene or only the panels went black.

## Check on the Quest

- [ ] **[You]** Swamp Duck, first flight. Things to judge by feel (all the numbers are in
      `swamp-duck/src/config.js`, `FLY`):
      - Flapping (v0.2 made it about twice as strong): does a normal flap register, and is it
        now too easy or still too tiring to stay up? Stats (Y) show `flap` for the last stroke;
        a trigger stroke is 2.4. Dials: `armGain`, `flapMin`, `flapThrust`.
      - Far reeds (v0.2): half the bushes, cattails and lilies now draw out to 300 m. Do
        distant shores look better? v0.3 won back the frame rate v0.2 lost on desktop (far
        half has no reflection, loads in quarter-chunks: 6.6M → 4.1M triangles). Does it hold
        72 fps on the Quest? Dials: `DETAIL_FAR`; trees at 80% (`SWAMP.treeDensity`) only
        saved 4%, so they stay at 100%.
      - Turning by lowering a wing (`turnRate`), climbing and diving by tilting your wrists
        (`pitchMax`; the wings on screen tilt with your wrists). Is wrist tilt the right pitch
        control, or would hand height or head pitch be better?
      - Landing, floating, paddling (right stick) and taking off again from the water.
      - Comfort: the edge-of-view vignette while turning (`COMFORT.vignette`, 0 turns it off).
      - Frame rate: Y shows the stats. If it drops below 72, try `?q=low` and/or `?fb=0.8` on
        the URL and say which helped.
      - Flying into a cloud (it whites out) and brushing through treetops (slows you, rumbles).

- [ ] **[You]** Neon Canyon v0.6, the lava and circuit caves, cave weather and the sequoias (hold one with "caves" and
      "around" on the start card, with "start at" 3 or 6 for a cave):
      - Frame rate in all three, looking up in the forest above all: leaves many layers deep are the
        kind of thing that slows a headset. If it drops, say where, and whether `?fb=0.8` helps.
      - Magma: too bright, or too busy to read? Do the pink column edges and red spikes stand out from
        the orange? Are the cinders near your face nice or annoying?
      - Motherboard: do the thin lines shimmer as you move? Can you read the 1s and 0s? Enough of them?
      - Cave-in (weather "STORM / CAVE-IN"): is the dust and the ring enough warning? Too much rock, or too
        little (`SKY.caveEvery`)? Does rubble read as deadly?
      - Blackout ("HAZE / BLACKOUT"): dark enough to be fun, or just unfair (`SKY.darkSecs`)? Are the
        pulses of light comfortable, and do they help?
      - Sequoias: do they feel huge? Is the canopy too low or too green?
- [ ] **[You]** Neon Canyon v0.5, the dashboard, draining vibe and boosts at any level (numbers in
      `neon-canyon/src/config.js`):
      - Dashboard: now 85 cm from your eyes and 42° down. Low enough, near enough, still readable at
        a glance? Dials: `VR.dashDown`, `dashAway`, `dashWidth`. B / Y puts it back in front of you.
      - Vibe drain (`VIBE.drain`, 1% a second rising to 2% at top speed): too slow, or too harsh on
        top of the 20% for a missed cyan crystal?
      - Boost (`BOOST.time`: 1, 2.3 and 4 seconds): is a one-crystal boost worth firing, and is
        saving up worth it? Does the shorter shockwave after a small one (`BOOST.clear`) leave
        you enough time? Does the grip ever fire one by accident, now that one crystal is enough?
- [ ] **[You]** Neon Canyon v0.4, surroundings and weather (hold one with "around" and "weather" on
      the start card; numbers in `neon-canyon/src/config.js`, `SKY`):
      - Storm: bolts land just over 2 seconds ahead of you (`stormAhead` less `stormWarn`). Enough
        time to react? Too many, or too few (`stormEvery`)? Are the flashes comfortable in the
        headset? Is the fire easy to tell from the spikes and crystals?
      - Haze: 3 seconds of view (`hazeSecs`). Hard in a fun way, or just unfair?
      - Undersea: do cyan crystals stand out from the coral and fish? Frame rate undersea
        (about as heavy as the caves).
      - Spike drop: does the height feel like a height?
- [ ] **[You]** Neon Canyon v0.3, the new zones (jump straight to one with "start at" on the card):
      - Neon Cave (3): does the cliff feel oppressive? Is there ever rock too close to your head?
        Is it too dark? It's the heaviest zone to draw: does it hold 72 fps?
      - Cyber Grotto (6): can you read the shoreline ahead in time? Do the cyan crystals stand out
        against the blue light? Frame rate (as heavy as the cave).
      - Sunken Gorge (4): is jumping between the ledges fun and readable? Can you tell in time
        which side is about to run out?
      - Ashen Canyon: deep enough now? (`highWall` heights in track.js.) Obelisks: right shape?
- [ ] **[You]** Neon Canyon v0.2 (numbers in `neon-canyon/src/config.js`, `VIBE` and `BOOST`):
      - Boost: is 1.5× speed (up to 216 km/h) comfortable in the headset? Does being steered round
        the walls feel OK?
      - The hue cycles (`CYCLE_HUES` in track.js): any colours to swap out? The first change is at
        6 km. Can you always tell crystals from the scenery?
- [ ] **[You]** Neon Canyon, first runs (numbers in `neon-canyon/src/config.js` and the top of
      `neon-canyon/src/track.js`):
      - Speed and comfort: it starts at 61 km/h and climbs to 144 km/h by ~6 km
        (`speedAt` in track.js). Is the forward rush OK in the headset, and is the top speed fun
        or too much?
      - Strafing: stick feel (`STRAFE`, `steerResponse`). Lean to strafe: is the 7 cm dead zone
        and 25 cm for full strafe right, or does it fire when you just look around? (`VR.leanDead`,
        `VR.leanFull`; turn it off on the start card.)
      - Hop to jump: does a real hop fire reliably, and does standing up or nodding set it off?
        (`VR.hopSpeed`.)
      - Head-on vs glancing: do crashes feel fair? (`PLAYER.glance`, `PLAYER.mantle`.)
      - The look: is the glitter sand sparkly enough (or too noisy) in the headset? Readability
        of columns, the cyan-outlined wall steps, spikes and gap edges at speed.
      - Punching crystals with your hands.
      - Frame rate: `?stats` (desktop) / try `?fb=0.8` if it drops below 72.
- [ ] **[You]** The full loop: hub → ENTER VR → card → intro → Launch → Neon Racer → back.
- [ ] **[You]** The resumes in VR (Mike's, Steph's and the 2023 one): readable when pulled in?
- [ ] **[You]** Bubble Breeze with the smaller bubbles, the Aquarium's bobbing fish, Old Index's sheen.
- [ ] **[You]** The canvas demos with their controller layouts (the Controls card beside each
      panel). Vibes Racer especially: it loads three.js from unpkg.com, which couldn't be
      tested here.
- [ ] **[You]** Memory: browse 20+ pages back and forth and watch for slowdown.
- [ ] **[You]** Frame rate in each environment.

## Maze of Apocrypha

- [ ] **[You]** The original jam zip, to go in `maze-of-apocrypha/original-release/` (its
      three files are already in).
- [ ] **[You]** Check the sound-effect names by ear (`original-assets/audio/`): they were
      named from spectrograms (bells 31–33, monster moans 67–70, monster growls 65–66, footsteps
      71–78). The growls are the least certain.
- [ ] **[You]** Listen to Delorean's two songs, converted back to MOD
      (`original-assets/audio/module-0.ogg`, `module-1.ogg`), and say if anything sounds off
      next to the DS (wrong notes, slides or volumes would point at the converter).
- [ ] **[You]** The ~2011 JS prototype zip, to go in `maze-of-apocrypha/original-2011-js/`, and
      the `sim-2011-generator.js` tool if you have it, for `maze-of-apocrypha/tools/`.
- [ ] **[Both]** Settle the open questions in `maze-of-apocrypha/DESIGN.md` (forgetting mode,
      walking toward an unseen end, VR scale, where progress leads, first gimmicks).
- [ ] **[Both]** Decide where you can die and what "ending the same way" means (DESIGN.md).
- [ ] **[Claude]** Build it: the walk-in opening and the generator first, then the bell and ghost.
      Desktop and VR as equals from the start, with flashlight + notebook in VR hands.
      Replace the mock-up pictures with real screenshots.

## Final Twenty Leagues VR

On hold until the watch game is open source and in the Connect IQ store, which makes its repo
(`mhwinder/final-twenty-leagues`) public.

- [ ] **[You]** Make the watch repo public (at the store release).
- [ ] **[Both]** Pick where the data loads from. Public is enough: raw.githubusercontent.com
      serves its files to any site, and can be pinned to the release tag so VR plays the store
      version. Turning on Pages for the watch repo is optional: it puts the files on the same
      site as the sandbox (add an empty `.nojekyll` so Jekyll leaves the files alone).
      No file list is needed: the data links by id (`track/main.json` names the start
      encounter, start biomes and bosses; each biome lists its `pool` and `nextbiome`), so
      the engine loads `data/<kind>/<id>.json` as it needs it.
- [ ] **[Both]** Pitch and pick what the VR version looks like (a giant watch face? the map
      as a table? the vistas around you?) and the controls.
- [ ] **[Claude]** Build it. Replace the watch screenshots with VR ones.

## Later

- [ ] **[Both]** `data-vr` hints on chery-winder pages, only where the engine's guessing is
      wrong (push to the chery-winder.com repo and upload to Dreamhost).
- [ ] **[Claude]** Pages shown as they are, on a panel, with html2canvas (see "Open
      questions" in PLANNING.md): for the archive pages and the page-element demos like
      warped_paragraph. About a day's work.
- [ ] **[Claude]** Swamp Duck ideas, once flight feels right: land on watchtower roofs;
      other birds and frogs, fish jumping, dragonflies; sounds of the swamp (frogs, insects);
      time of day; a duck's reflection under you in VR; back into other biomes (Regions had
      city, farm and highlands).
- [ ] **[Both]** Neon Canyon: more variety for the caves. Magma, Motherboard and cave weather are built (v0.6).
      Claude's other suggestions, to pick from:
      - **More kinds of cave:** *Geode* (walls of big glowing crystals; must not look like the ones
        you collect), *Glowcap* (giant neon mushrooms, drifting spores), *Buried City* (old neon signs
        and machinery stuck in the rock).
      - **More caves** only once there are more open zones: about one cave to every two open zones.
        Keep them spaced out, since the surroundings outside change while you're in one.
- [ ] **[Claude]** Neon Canyon ideas: more track styles (pitched: Skyline rooftops, Pulse Grid,
      Crusher Works, Storm Reef),
      a sector choice between areas, such as a fork to the cave or the causeway (the owner's
      idea, banked until there's more reason for it),
      boost pads and slow tiles in the spirit of the old runners, a
      ghost of your best run, a daily seed, a leaderboard.
- [ ] **[Claude]** Typing into a demo's text boxes from VR (trajectory.html's starting values).
