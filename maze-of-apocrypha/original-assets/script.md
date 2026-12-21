# The original script

Every line of text in the DS game, pulled from the ROM (`script-raw.txt` is the raw dump, in the
order it's stored), sorted into the game's sections and lined up with the walkthrough in
`../original-release/WALKTHROUGH_Maze_of_Apocrypha.txt`.

The bottom screen was 32 characters wide. Each section has a **story** passage from the
narrator, shown on arrival, and **three hints** behind Select: a subtle one, a closer one, and
one that says outright what to do (the release README: "there are 3 hints per puzzle with the
final hint outright telling you what to do").

Which section each passage belongs to is worked out from the stored order and the walkthrough;
the three "shadow" lines are respawn messages (see section 9).

---

## Title

> Press Start

## Intro: the narrator's warning

> I've told you many times not to enter The Maze. It is an evil and dangerous place. Don't
> listen to the rumors of treasure. The treasure within already has an owner.
>
> *Press Select for Hints*

## 1. The endless halls: the bell and the shadow

*Walkthrough: hold forward until you're inside and hear a bell. Wander until another bell,
stop, turn around and go back: a shape moves left or right. Follow it around several turns.*

> The Maze is not a building. It might better be described as some horrid creature, waiting
> patiently for you to enter. Once inside, you would find its mouth closed making you a pawn to
> its devices.

1. The halls seem endless, which in fact, is true. Maybe there is something hiding unseen to be
   your guide?
2. That bell rings ominously. There is nothing ahead that could be its source.
3. When the bell rings, turn around and follow the shadow.

## 2. Trapped in a single tile

*Walkthrough: you hit a dead end and are trapped in a single tile. Touch the bottom screen and
the wall fades away.*

> The Maze can't be fooled. The Maze will trap you inside leaving you only to batter helplessly
> against the walls.

1. The Maze is as fluid as it is unyielding. What you see may only exist until you can grasp
   its secrets.
2. Can you feel the secret? The truth taps the wall.
3. The wall stands before you, all you need do is touch it.

## 3. The tunnel of lies

*Walkthrough: the next area goes on forever until you face a wall and touch the screen again.*

> I've been around for a long time collecting the rumors and stories about The Maze. There was
> even a time where I was tempted to enter, but I know that nothing good will come of it.

1. It's a tunnel of lies.
2. You dare not trust its walls.
3. They will dissolve with a touch.

## 4. The three-exit room

*Walkthrough: past the room with snow falling through the skylight, a room with three paths
forward and one back. Stand in front of each: scary sounds at the first two, a bell at the
third. Take the bell's hallway.*

> Entering The Maze is your choice of course. But remember, choices have consequences.

1. Every choice is different, if you can only descry the differences.
2. Which choice sounds the best?
3. Listen to the hallways, follow the bells.

## 5. Pitch black

*Walkthrough: go down that hallway until you see only black. Turn until you hear a bell, walk
forward (lots of bells), and when they stop, turn until you hear them again. Repeat until you
see snowflakes in the distance.*

> There are no choices in The Maze.

1. It will lead you where it pleases.
2. Follow what you cannot see.
3. Keep following the bells.

## 6. The snowy darkness

*Walkthrough: wander the snowy darkness without walking in the snow.*

> I often wonder, does The Maze have a will? If so, what does it want? Surely the safest way to
> protect it's prize would be to close the door entirely.

1. Sometimes the unknown provides more protection than the alternative.
2. The chill cuts to the bone.
3. Avoid the snow.

## 7. The Path

*Walkthrough: the snow fades and you're on a path surrounded by darkness. Walk off it; if a
path appears in front of you, turn away and carry on. When the bell rings, turn until you see a
light place in the distance and walk into it.*

> The Maze must want you to enter! I'd say that's more reason to stay out.

1. The Maze will do to you whatever it pleases.
2. Do you obey?
3. Don't follow the Path.

## 8. The changing light

*Walkthrough: a new space with changing light. Don't walk or turn while it's dark.*

> I've been watching over The Maze all my life. I've seen more people enter than I can count.

1. The darkness here seems more foreboding than before.
2. Combat the darkness with stillness.
3. Walk only when you can see light.

## 9. The red section: the monster and the treasure

*Walkthrough: the screen turns red and music plays. At the end of the hallway a monster
approaches: jump into a cubby, wait for it to pass, run the other way. In the large room, take
the exit on the same side as the monster. In the dark, five monsters come at you: turn back to
the light and the chest, wait for it to open, then go to the light. Get too close to the
monster and you're back at the start of the red section.*

These three lines are the **respawn messages**. Getting munched by the monster in the later
stages sends you back, and one of them scrolls in after you respawn. They were taped in late in
the jam, outside the main dialogue code, which is why they're stored apart, next to "Press
Start" and "The End". (A fan translation of the game, made by patching the text, missed these
three.)

- The shadow hungers.
- The shadow will protect the way.
- The shadows will not allow you to pass.

## The end

> I hope after this story you understand why you shouldn't enter THE MAZE.

> I never did learn what the treasure was.
>
> You see, I once met a man who escaped The Maze. He told me the story...
>
> As he lay dying at its door.

> The End
