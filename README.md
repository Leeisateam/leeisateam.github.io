# Leeisateam

A static website with Ice Tag, Ice Duel, and Crossing Lanes in the public games
catalog. You can open it from an extracted folder or serve the same files on
GitHub Pages. The games run in the browser with no build step, backend, or
external dependencies.

## Open locally

To preview the site with the same clean directory URLs used on GitHub Pages,
run `python -m http.server 8000` from the repository root and open
`http://localhost:8000/`.

You can also extract the entire ZIP and double-click the top-level
`index.html` to open the Games tab without a web server. Keep the folders
together. In this offline `file://` mode, the navigation script adds the
filename to directory links so they open a page instead of a folder listing.

## Publish on GitHub Pages

Upload or commit the extracted contents to your repository’s publishing root.
The top-level `index.html`, `assets/`, and `games/` should be beside one another
in the folder selected in your repository’s Pages settings. Link to page
directories (for example, `games/ice-tag/` and `problems/4/`) rather than
their `index.html` files. GitHub Pages serves the index file automatically.
The trailing slash keeps page-relative assets resolving correctly. If someone
opens an old HTTP(S) URL ending in `/index.html`, the navigation script replaces
it with the directory URL in the address bar without reloading the page,
preserving any query parameters and fragment.

## Where to edit

| Location | What it contains |
| --- | --- |
| `index.html` | Homepage and game cards for the Games tab |
| `assets/site.css` | Ice Tag’s shared font, page background, colors, navigation, and catalog |
| `about/index.html` | About page |
| `problems/index.html` | Problems page |
| `problems/problems.css` | Problemset and problem-page styles |
| `scripts/publish_problem.py` | Generate a problem page and catalog entry from LaTeX |
| `games/tic-tac-toe/` | Five in a Row (unlisted) |
| `games/ice-tag/` | Ice Tag |
| `assets/ice-art.js` | Shared ice, water and character sprites |
| `games/ice-duel/` | Ice Duel and its local search engine |
| `games/crossing-lanes/` | Crossing Lanes |

Each game’s `index.html` contains its interface, `game.css` styles its board
and controls, `game.js` handles interaction and match state, and `engine.js`
contains its rules and computer player.

## Add a problem from LaTeX

Run this from the repository root with Python 3.10+, Pandoc 3.x and Node.js on
your PATH. For files containing TikZ diagrams, also install `pdflatex` with
TikZ, `standalone` and AMS packages, plus Poppler's `pdftocairo`.

```sh
python scripts/publish_problem.py "path/to/my problem.tex" 4
```

Use an unused number for a new problem. The command generates
`problems/4/index.html`, copies any figures into `problems/4/tex-assets/`,
and adds the entry to `problems/index.html`. Open the generated page to
check it, then commit the generated changes as usual. The number is the
problem's URL and favourite ID. To revise a generated problem, rerun the
same command with the same number.

The importer accepts the problem-book format used by the batch `.tex` files:

```latex
\problem{1600}{A Coin Toss}{Probability,Expected Value}
\begin{statement}
% description: Find the expected number of heads when a fair coin is tossed.
What is the expected number of heads in one fair coin toss?
\end{statement}
\hint{Use an indicator variable.}
\begin{solution}
Let \(X\) be the number of heads. Then \(\mathbb E[X]=1/2\).
\end{solution}
```

Use `--entry 2` to pick the second `\problem` in a batch. Hints are optional.
The optional plain-text `% description:` comment at the start of the statement
sets the spoiler-free search and sharing description; otherwise the publisher
uses the title, rating and tags. It also adds the canonical problem URL to
`sitemap.xml`.
The importer supports lists, tables, ordinary LaTeX math, the book's
`\Prob`, `\answer`, `\keyidea`, `\watchout` and `\takeaway` macros, local web
images, and TikZ pictures. Custom packages, cross-references and additional
book macros may need adaptation. Keep the `.tex` as your source and rerun the
importer after editing it. The script does not publish the source file itself.

For a TikZ figure, put a plain-text alternative immediately before the picture:

```latex
% diagram-alt: A triangle with its right angle at A and hypotenuse BC.
\begin{tikzpicture}
  % ...
\end{tikzpicture}
\par\small\textcolor{BookGray}{A right triangle.}
```

The alternative should explain spatial relationships that the caption omits.
When a diagram carries a proof step, explain that step in the surrounding
prose too. A meaningful caption can be the text equivalent on its own; an
uncaptioned TikZ picture requires a nonempty alternative. When revising
Paper.io or Portal Placement Game, preserve the diagram descriptions by
adding these comments to the original LaTeX source before republishing.

By default, one **Show solution** button reveals the entire solution. Use
ordinary headings for sections and subsections; do not put them in nested
expandable boxes. Keep this behavior when editing problem pages manually.

For a problem with genuinely separate lettered parts, you can explicitly opt
into one solution box per part: add `% solution-part-disclosures`
inside the `solution` environment and start each part with a heading such as
`\subsection*{(a) Title}`. Consecutive headings such as `(d)(i)` and `(d)(ii)`
share one box; subsubsections remain visible within it. Text before the first
part appears as a solution overview, so keep it free of spoilers.

Published pages need only the static files. Existing pages have native MathML
as a fallback, and imported pages contain pre-rendered KaTeX with MathML for
assistive technology. Fonts and rendering assets are bundled under
`problems/vendor/`.

## Add another game

1. Create a new folder such as `games/my-game/`. Name the game page
   `index.html` and place its CSS, scripts, and assets in the same folder.
2. Link `../../assets/site.css` first and the game’s CSS second. Copy a header
   from an existing game page to add the Games, Problems, and About tabs.
   Include `../../assets/navigation.js` with `defer` for local file navigation.
3. Copy one card in the top-level `index.html`. Set its link to
   `games/my-game/`, update the title and description, and give its
   title and description their own IDs if you use `aria-labelledby` and
   `aria-describedby`.

Five in a Row is unlisted: its game page remains at its original URL, but it is
not linked from the catalog and has a `noindex` robots meta tag. To relist it,
restore its homepage card from Git history, update the homepage description,
and remove the `noindex` tag from its game page.

Five in a Row starts on a 9 × 9 board with five in a row, bot difficulty 10,
and the human playing X. Use Options in the game to change those settings.

Each game automatically saves its latest match (including moves and settings)
in browser storage and restores it on return. The saves are local to the
browser and site origin. Starting a new game normally replaces that game's
save. If another tab changes the save, the stale tab stops autosaving and
offers a choice: save its own match instead or reload the other tab's saved
match. You can continue playing in memory without choosing either.

The problem catalogue remembers its filters and sorting in the current tab.
Problem links remain clean. Use **Copy filter link** to explicitly share a
filtered list.

The sitemap lists public pages, not the unlisted Five in a Row game. When
adding or removing a non-problem page, update `sitemap.xml` as appropriate.

Ice Duel opens on a 9 × 9 board with Blaze against level 10 Amber. Auto
keeps the chosen colour and uses previously solved starting outcomes to
choose who opens. Level 10 still rotates the opponent’s moves by 180° when
playing second on even boards. There is no opening book.

A local worker searches possible replies while you play. It checks for
guaranteed cuts and bounds how long each player can survive once the
board splits. The worker targets 135 ms per turn. The interface keeps a
legal move ready for a 160 ms fallback if the worker is late or blocked.

Run the cross-tab match storage tests with
`node --test scripts/match-storage.test.js`.

Run the Ice Duel engine tests with `node --test games/ice-duel/engine.test.js`.
