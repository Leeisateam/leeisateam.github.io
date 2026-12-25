/* Small, independent play-throughs. No match storage or background searches. */
(() => {
  "use strict";

  const engine = window.CrossingEngine;
  const sides = ["Blue", "Red"];
  const file = x => String.fromCharCode(97 + x);
  const square = ([x, y]) => file(x) + (y + 1);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function example(panel) {
    const n = Number(panel.dataset.size);
    const opening = engine.loadHistory(n, Array.from(panel.dataset.moves, Number));
    const history = [opening.positions.at(-1)];
    const moves = [];
    const current = () => history.at(-1);
    const diagram = element("div", "board-diagram");
    const board = element("div", "board");
    const ranks = element("div", "row-labels");
    const files = element("div", "column-labels");
    ranks.setAttribute("aria-hidden", "true");
    files.setAttribute("aria-hidden", "true");
    diagram.style.setProperty("--n", n);
    diagram.append(ranks, board, files);
    for (let i = 0; i < n; i++) {
      ranks.append(element("span", "", n - i));
      files.append(element("span", "", file(i)));
    }

    const tools = element("div", "example-tools");
    const status = element("div", "example-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-atomic", "true");
    const turn = element("strong", "");
    const line = element("p", "example-line");
    const note = element("p", "example-note");
    status.append(turn, line, note);
    const controls = element("div", "example-actions");
    const best = element("button", "button primary", "Engine move");
    const undo = element("button", "button", "Undo");
    const reset = element("button", "button", "Reset");
    controls.append(best, undo, reset);
    tools.append(status, controls);
    panel.append(diagram, tools);

    function play(lane, keyboard = false) {
      const move = engine.moveDetails(current(), lane);
      const next = engine.advance(current(), lane);
      moves.push(move);
      history.push(next);
      render();
      if (keyboard) (board.querySelector("button.origin") || undo).focus({ preventScroll: true });
    }

    function render() {
      const p = current();
      const legal = engine.legalMoves(p);
      const player = sides[p.turn];
      const last = moves.at(-1);
      board.replaceChildren();
      for (let y = n - 1; y >= 0; y--) {
        const row = element("div", "board-row");
        for (let x = 0; x < n; x++) {
          const blue = x > 0 && p.blue[x] === y;
          const red = y > 0 && p.red[y] === x;
          const lane = p.turn ? y : x;
          const origin = legal.includes(lane) && (p.turn ? red : blue);
          const target = legal.includes(lane) && (p.turn ? p.red[y] + 1 === x : p.blue[x] + 1 === y);
          const cell = element(origin || target ? "button" : "div", "cell");
          if ((x + y) % 2) cell.classList.add("alt");
          if (y === n - 1) cell.classList.add("top-edge");
          if (x === n - 1) cell.classList.add("right-edge");
          if (!x && !y) cell.classList.add("corner");
          if (last && last.to[0] === x && last.to[1] === y) cell.classList.add("last-to");
          if (blue || red) {
            const piece = element("span", "piece " + (blue ? "blue" : "red"));
            if ((blue ? y : x) === n - 1) piece.classList.add("finished");
            piece.append(element("i", "arrow"));
            cell.append(piece);
            if (!origin) cell.append(element("span", "sr-only", (blue ? "Blue " : "Red ") + square([x, y])));
          }
          if (origin || target) {
            const move = engine.moveDetails(p, lane);
            cell.dataset.side = p.turn;
            cell.classList.add(origin ? "origin" : "target");
            cell.setAttribute("aria-label", player + " " + square(move.from) + " to " + square(move.to));
            if (target) cell.tabIndex = -1;
            cell.onclick = event => play(lane, event.detail === 0);
          }
          row.append(cell);
        }
        board.append(row);
      }
      turn.textContent = legal.length ? player + " to move" : sides[1 - p.turn] + " wins";
      turn.className = (legal.length ? p.turn : 1 - p.turn) ? "red-text" : "blue-text";
      line.textContent = last
        ? sides[last.side] + " played " + square(last.from) + "–" + square(last.to) + "."
        : "Choose a piece or a marked square. You control both sides.";
      note.textContent = "";
      if (!legal.length) {
        note.textContent = player + " has no legal move.";
      } else if (last) {
        const result = engine.pick(p, { solve: true, budget: 45 });
        if (result.exact) {
          const winner = result.score > 0 ? player : sides[1 - p.turn];
          note.textContent = winner + " can force a win in " + result.plies +
            (result.plies === 1 ? " more move." : " more moves.");
        } else {
          note.textContent = "No proof within this short search.";
        }
      }
      best.disabled = !legal.length;
      undo.disabled = reset.disabled = !last;
    }

    best.onclick = () => {
      const result = engine.pick(current(), { solve: true, budget: 45 });
      if (result.lane) play(result.lane);
    };
    undo.onclick = () => {
      history.pop();
      moves.pop();
      render();
    };
    reset.onclick = () => {
      history.length = 1;
      moves.length = 0;
      render();
    };
    render();
    panel.hidden = false;
  }

  document.querySelectorAll(".example[data-moves]").forEach(example);
})();
