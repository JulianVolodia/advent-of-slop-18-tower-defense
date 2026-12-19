# Tower defense

Made for [Advent of AI Slop](https://advent-of-slop.quesma.com), day 18: "Santa's coming to town. Unfortunately, so is
his entire army. Build a tower defense game where the goal is to survive for at least one minute."

Build towers along the snowy road and hold out for 60 seconds. If too many of Santa's elves, toy soldiers and snow
brutes reach the village, it falls.

- **Snowball**: cheap and quick, single target.
- **Candy cannon**: slow, heavy shot with splash damage.
- **Icicle**: weak, but slows enemies down.

Controls: click the snow to build (keys 1 to 3 or the toolbar pick the tower), click or press R to play again after
the game ends.

## Difficulty

**Level: medium.** Easy for the first 12 seconds, hard from 35 seconds on. Enemies come in three stages:

| Time        | Stage                 | Enemies                              |
|-------------|-----------------------|--------------------------------------|
| 0:00 to 0:12 | 1 of 3: elves only    | Elves, 30 HP, fast, leak 1 life      |
| 0:12 to 0:35 | 2 of 3: toy soldiers | Elves and toy soldiers, 90 HP, leak 2 |
| 0:35 to 1:00 | 3 of 3: snow brutes  | All three, brutes 260 HP, leak 3     |

Enemies arrive faster as time passes: a new one every 2.1 seconds at the start, down to one every 0.6 seconds at
the end.

Rough numbers for a full minute, estimated from the spawn rules (not measured in playtests):

- About 50 enemies, around 3,500 HP in total.
- About 750 gold in total: passive income plus kill rewards. Enough for roughly 10 to 12 towers if you spend it well.
- You start with 12 lives. A brute that reaches the village costs 3 of them.

## Sources

No external data, pictures or sounds. Everything is drawn in code on a canvas.

## How it was made

Built with Claude (Anthropic's model) in Claude Code, from a single prompt for the day's task. Plain TypeScript and
the HTML canvas, no game library. Built with Vite and pnpm, published with GitHub Pages.
