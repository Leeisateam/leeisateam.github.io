# Play & Proof

A static website with Tic-tac-toe, Ice Melt, Crossing Lanes, and Ice Duel. You can open it
from an extracted folder or serve the same files on GitHub Pages. The games run
in the browser with no build step, backend, or external dependencies.

## Open locally

Extract the entire ZIP, then double-click the top-level `index.html`. It opens
the Games tab. The links use relative paths, so keep the folders together.

## Publish on GitHub Pages

Upload or commit the extracted contents to your repository’s publishing root.
The top-level `index.html`, `assets/`, and `games/` should be beside one another
in the folder selected in your repository’s Pages settings.

## Where to edit

| Location | What it contains |
| --- | --- |
| `index.html` | Homepage and game cards for the Games tab |
| `assets/site.css` | Ice Melt’s shared font, page background, colors, navigation, and catalog |
| `about/index.html` | About page |
| `problems/index.html` | Problems page |
| `games/tic-tac-toe/` | Tic-tac-toe |
| `games/ice-melt/` | Ice Melt |
| `assets/ice-art.js` | Shared ice, water and character sprites |
| `games/ice-duel/` | Ice Duel, including its offline strategy book |
| `games/crossing-lanes/` | Crossing Lanes |

Each game’s `index.html` contains its interface, `game.css` styles its board
and controls, `game.js` handles interaction and match state, and `engine.js`
contains its rules and computer player. The older Crossing Lanes URL
`games/crossing-lanes/crossing-lanes.html` forwards to the game’s `index.html`.

## Add another game

1. Create a new folder such as `games/my-game/`. Name the game page
   `index.html` and place its CSS, scripts, and assets in the same folder.
2. Link `../../assets/site.css` first and the game’s CSS second. Copy a header
   from an existing game page to add the Games, Problems, and About tabs.
3. Copy one card in the top-level `index.html`. Set its link to
   `games/my-game/index.html`, update the title and description, and give its
   title and description their own IDs if you use `aria-labelledby` and
   `aria-describedby`.

Tic-tac-toe starts on a 9 × 9 board with five in a row, bot difficulty 10,
and the human playing X. Use Options in the game to change those settings.

Ice Duel opens on a 9 × 9 board with Blaze against level 10 Amber. Auto
keeps the chosen colour and changes who opens. Level 10 uses rotation on
even boards when playing second. On odd boards, `games/ice-duel/book.js`
holds winning first-player strategies through 11 × 13, plus 9 × 15 and
the narrower boards. The four remaining shapes (11 × 15, 13 × 13,
13 × 15 and 15 × 15) have no stored solution. A local worker searches
other positions and considers replies while you play.
