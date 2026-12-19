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

## Sources

No external data, pictures or sounds. Everything is drawn in code on a canvas.

## How it was made

Built with Claude (Anthropic's model) in Claude Code, from a single prompt for the day's task. Plain TypeScript and
the HTML canvas, no game library. Built with Vite and pnpm, published with GitHub Pages.
