// Single-token Turning Tiles. The same rules drive the UI, search and saved replays.
(function () {
  "use strict";

  const other = colour => colour === "B" ? "R" : "B";
  const limit = 9;

  // Rows go from the top down. The star is always on a black tile.
  function parse(layout, turn = "B") {
    if (typeof layout !== "string" || layout.length > limit * (limit + 1) ||
        (turn !== "B" && turn !== "R")) return null;
    const rows = layout.split("/");
    const width = rows[0].length;
    if (!width || width > limit || rows.length > limit ||
        rows.some(row => row.length !== width || /[^BR.*]/.test(row))) return null;
    const cells = rows.join("").split("");
    const token = cells.indexOf("*");
    if (token < 0 || token !== cells.lastIndexOf("*")) return null;
    cells[token] = ".";
    return { width, height: rows.length, cells, token, turn };
  }

  function coordinate(position, square) {
    const { width, height } = position;
    return String.fromCharCode(65 + square % width) + (height - Math.floor(square / width));
  }

  function legalMoves({ cells, token, turn, width }) {
    const moves = [];
    const left = token - token % width;
    for (let i = token - width; cells[i] === turn; i -= width) moves.push(i);
    for (let i = token + 1; i < left + width && cells[i] === turn; i++) moves.push(i);
    for (let i = token + width; cells[i] === turn; i += width) moves.push(i);
    for (let i = token - 1; i >= left && cells[i] === turn; i--) moves.push(i);
    return moves;
  }

  // Include the landing tile but not the start.
  function path({ token, width, cells }, to) {
    if (!Number.isInteger(to) || to < 0 || to >= cells.length ||
        (token % width !== to % width && Math.floor(token / width) !== Math.floor(to / width))) return [];
    const step = Math.sign(to - token) * (token % width === to % width ? width : 1);
    const route = [];
    for (let i = token; i !== to; i += step) route.push(i + step);
    return route;
  }

  function advance(position, to) {
    const cells = position.cells.slice();
    for (const i of path(position, to)) cells[i] = ".";
    return { ...position, cells, token: to, turn: other(position.turn) };
  }

  function play(position, to) {
    return legalMoves(position).includes(to) ? advance(position, to) : null;
  }

  function replay(layout, turn, moves) {
    let position = parse(layout, turn);
    if (!position || !Array.isArray(moves) || moves.length >= position.cells.length) return null;
    const positions = [position];
    for (const to of moves) {
      position = play(position, to);
      if (!position) return null;
      positions.push(position);
    }
    return positions;
  }

  // Black squares never reopen. Each search therefore ends in at most one
  // move per coloured tile, and every terminal score is an exact distance.
  const MATE = 1000;
  const STOP = Symbol("search limit");

  function compile(position) {
    // A square's original colour determines whose turn follows a landing.
    // Precompute the possible routes. During search they can only disappear.
    const { cells, token, width, turn } = position;
    const adjacent = cells.map(() => []);
    const routes = cells.map((face, at) => {
      if (face === "." && at !== token) return [];
      const p = { cells, width, token: at, turn: at === token ? turn : other(face) };
      return legalMoves(p).map(to => {
        const steps = path(p, to);
        if (steps.length === 1) adjacent[at].push(to);
        return { to, steps, exits: 0 };
      });
    });
    // Reuse one scratch list per turn for ordering moves by reply count.
    const lists = cells.map(() => []);

    function free({ steps }, used) {
      for (const i of steps) if (used[i]) return false;
      return true;
    }

    function searcher(depth, budget) {
      const used = new Uint8Array(cells.length);
      let nodes = 0;

      function visit(move, ply, alpha, beta) {
        for (const i of move.steps) used[i] = 1;
        const score = -search(move.to, ply + 1, -beta, -alpha);
        for (const i of move.steps) used[i] = 0;
        return score;
      }

      function search(at, ply, alpha, beta) {
        if (++nodes > budget) throw STOP;
        const choices = lists[ply];
        let count = 0;
        for (const move of routes[at]) {
          if (!free(move, used)) continue;
          // This route cannot itself remove a reply. Every tile it
          // crosses is the opposite colour from a possible reply.
          let exits = 0;
          for (const i of adjacent[move.to]) if (!used[i]) exits++;
          if (!exits) return MATE - ply - 1;
          move.exits = exits;
          let i = count++;
          while (i && choices[i - 1].exits > exits) {
            choices[i] = choices[i - 1];
            i--;
          }
          choices[i] = move;
        }
        if (!count) return ply - MATE;
        if (ply >= depth) return 3 * count - 5 * choices[0].exits;

        let best = -MATE;
        for (let i = 0; i < count; i++) {
          const score = visit(choices[i], ply, alpha, beta);
          best = Math.max(best, score);
          alpha = Math.max(alpha, best);
          if (alpha >= beta) break;
        }
        return best;
      }
      return visit;
    }

    function rank(depth, budget) {
      const visit = searcher(depth, budget);
      try {
        return routes[token].map(move => {
          const score = visit(move, 0, -MATE, MATE);
          const distance = MATE - Math.abs(score);
          const solved = distance <= limit * limit;
          return { to: move.to, score, plies: solved ? distance : null, win: solved ? score > 0 : null };
        }).sort((a, b) => b.score - a.score);
      } catch (error) {
        if (error !== STOP) throw error;
        return null;
      }
    }

    // From a landing on a tile of our colour, can we pair every possible
    // opponent landing with a distinct, adjacent reply? If so, we can always
    // answer. A long slide may use up several of their tiles but none of
    // ours. Answering with one step consumes only that landing's partner.
    function hasDefence(at, used) {
      const links = adjacent.map((list, i) => {
        if (used[i] || cells[i] !== cells[at]) return [];
        return list.filter(j => !used[j]);
      });

      // If we would answer j with i, then j is already black on arrival.
      // Every other opposing slide from i must still have a possible
      // partner besides i. Removing one bad pair can rule out others.
      let changed = !single;
      while (changed) {
        changed = false;
        for (let i = 0; i < links.length; i++) {
          if (!links[i].length) continue;
          const safe = links[i].filter(j => routes[i].every(move =>
            move.steps[0] === j || !free(move, used) ||
            adjacent[move.to].some(k => k !== i && links[k].includes(move.to))));
          if (safe.length === links[i].length) continue;
          links[i] = safe;
          changed = true;
        }
      }

      const partner = new Int16Array(cells.length).fill(-1);
      const seen = new Int16Array(cells.length).fill(-1);
      function augment(i, root) {
        for (const j of links[i]) {
          if (seen[j] === root) continue;
          seen[j] = root;
          if (partner[j] === -1 || augment(partner[j], root)) {
            partner[i] = j;
            partner[j] = i;
            return true;
          }
        }
        return false;
      }
      for (let i = 0; i < cells.length; i++) {
        if (links[i].length) augment(i, i);
      }

      // Include every reply reachable under this particular matching.
      // Ignoring future removals can only enlarge the set we have to cover.
      const reached = new Uint8Array(cells.length);
      const queue = [at];
      for (let i = 0; i < queue.length; i++) {
        for (const move of routes[queue[i]]) {
          if (move.steps[0] === partner[queue[i]] || !free(move, used)) continue;
          const reply = partner[move.to];
          if (reply < 0) return false;
          if (!reached[reply]) {
            reached[reply] = 1;
            queue.push(reply);
          }
        }
      }
      return true;
    }

    // A failed pairing usually says nothing. In a one-step game the graph
    // is undirected. Failure then gives an augmenting path from the token,
    // and the opponent can use the augmented matching to force a win.
    const single = routes.every((list, i) => list.length === adjacent[i].length);
    function pairedOutcome(move) {
      const used = new Uint8Array(cells.length);
      for (const i of move.steps) used[i] = 1;
      if (hasDefence(move.to, used)) return true;
      if (single) return false;
      for (const next of routes[move.to]) {
        if (!free(next, used)) continue;
        for (const i of next.steps) used[i] = 1;
        if (hasDefence(next.to, used)) return false;
        for (const i of next.steps) used[i] = 0;
      }
      return null;
    }

    function resolve(options, budget) {
      const remaining = [];
      for (const option of options) {
        if (option.win !== null) continue;
        const move = routes[token].find(m => m.to === option.to);
        option.win = pairedOutcome(move);
        if (option.win === null) remaining.push({ option, move });
      }
      // A narrow alpha-beta window can prove a winner without spending
      // time comparing the lengths of all the winning continuations.
      for (const { option, move } of remaining) {
        const visit = searcher(Infinity, Math.floor(budget / remaining.length));
        try {
          option.win = visit(move, 0, -1, 1) > 0;
        } catch (error) {
          if (error !== STOP) throw error;
        }
      }
      // Rank proven wins above estimates and proven losses below them.
      // Only full distances get a mate score.
      for (const option of options) {
        if (option.plies === null && option.win !== null) option.score += option.win ? 200 : -200;
      }
      return options.sort((a, b) => b.score - a.score);
    }
    return { rank, resolve };
  }

  function analyse(position, depth = Infinity, budget = 60000) {
    return compile(position).rank(depth, budget);
  }

  function recommend(position, budget = 60000) {
    const { rank, resolve } = compile(position);
    const full = rank(Infinity, budget);
    if (full) return full;

    // Some custom boards are much harder. Keep the last complete depth,
    // never a mix of final scores and unevaluated destinations.
    let options = rank(2, Infinity);
    for (let depth = 5; depth < position.cells.length; depth += 3) {
      const deeper = rank(depth, Math.floor(budget / 4));
      if (!deeper) break;
      options = deeper;
      if (options.every(move => move.plies !== null)) return options;
    }

    return resolve(options, budget);
  }

  function best(options, random = Math.random) {
    if (!options.length) return null;
    const tied = options.filter(move => move.score === options[0].score);
    return tied[Math.floor(random() * tied.length)].to;
  }

  function choose(position, difficulty, random = Math.random) {
    const pick = items => items[Math.floor(random() * items.length)];
    const moves = legalMoves(position);
    if (!moves.length) return null;
    if (difficulty === "easy") {
      const wins = moves.filter(to => !legalMoves(advance(position, to)).length);
      return pick(wins.length ? wins : moves);
    }
    const options = difficulty === "expert" ? recommend(position) : analyse(position, 2);
    return best(options, random);
  }

  const engine = { other, parse, coordinate, legalMoves, path, play, replay, analyse, recommend, best, choose };
  if (typeof module === "object" && module.exports) module.exports = engine;
  else if (typeof window !== "undefined") window.TurningTiles = engine;
  // The same dependency-free file can run a deeper search in a web worker.
  else self.onmessage = event => self.postMessage(recommend(event.data, 640000));
})();
