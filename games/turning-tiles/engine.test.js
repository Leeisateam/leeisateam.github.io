"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const E = require("./engine.js");
const boards = require("./boards.js");

test("rectangles, coordinates and exactly one shared star on black", () => {
  const p = E.parse("R.BB/.*RB/BBRB", "R");
  assert.equal(p.token, 5);
  assert.equal(p.cells[5], ".");
  assert.equal(E.coordinate(p, 0), "A3");
  assert.equal(E.coordinate(p, 11), "D1");
  assert.deepEqual(E.legalMoves(p), [6]);
  for (const bad of [null, {}, 12, "", "B", "**", "*>", "*/", "/B*", "*./B", "BBBBBBBBB*"]) {
    assert.equal(E.parse(bad), null);
  }
  assert.equal(E.parse("B*", "orange"), null);
});

test("all intermediate stops are legal, with no wrap, jumps, turns or diagonals", () => {
  const p = E.parse("R.BB./BRBRB/BB*BB/RRBRR/B.R.B");
  assert.deepEqual(E.legalMoves(p), [7, 2, 13, 14, 17, 11, 10]);
  for (const bad of [-1, 3, 5, 8, 9, 12, 15, 16, 20, 22, 24, 25, 13.5, "13", NaN]) {
    assert.equal(E.play(p, bad), null);
  }
  assert.deepEqual(E.legalMoves(E.parse("RR*/BBB")), [5]);
  assert.deepEqual(E.legalMoves(E.parse("BBB/*RR")), [0]);
  assert.deepEqual(E.legalMoves(E.parse("*B.BBR")), [1]);
  assert.deepEqual(E.legalMoves(E.parse("*BRBB")), [1]);
  assert.deepEqual(E.legalMoves(E.parse("B/B/*/B")), [1, 0, 3]);
});

test("flip the full route, pass the star, and lose only if the next player is stuck", () => {
  const p = E.parse("*BBR");
  const short = E.play(p, 1);
  assert.equal(short.turn, "R");
  assert.equal(short.cells.join(""), "..BR");
  assert.deepEqual(E.legalMoves(short), []);
  assert.equal(E.choose(short, "expert"), null);
  const long = E.play(p, 2);
  assert.equal(long.cells.join(""), "...R");
  assert.equal(long.token, 2);
  assert.deepEqual(E.legalMoves(long), [3]);
  assert.deepEqual(E.legalMoves(E.play(long, 3)), []);
  assert.equal(p.cells.join(""), ".BBR");
  assert.deepEqual(E.play(E.parse("BBB*"), 0).cells, [".", ".", ".", "."]);
  assert.deepEqual(E.analyse(p).map(m => [m.to, m.win, m.plies]), [[1, true, 1], [2, false, 2]]);
  for (const difficulty of ["easy", "normal", "expert"]) {
    assert.equal(E.choose(p, difficulty, () => .99), 1);
  }
});

test("a saved game is reconstructed only from a legal sequence of moves", () => {
  const layout = "RBB/R*R/.RB";
  const positions = E.replay(layout, "R", [5, 2, 0]);
  assert.equal(positions, null); // Can't jump over the blue tile.
  const valid = E.replay(layout, "R", [5, 2]);
  assert.deepEqual(valid.map(p => p.token), [4, 5, 2]);
  assert.deepEqual(valid.map(p => p.turn), ["R", "B", "R"]);
  assert.deepEqual(valid.map(p => p.cells.join("")), ["RBBR.R.RB", "RBBR...RB", "RB.R...RB"]);
  for (const moves of [null, "52", [4], [5, 4], [1], [5, "2"], [5, 2, 1], Array(20).fill(5)]) {
    assert.equal(E.replay(layout, "R", moves), null);
  }
  assert.equal(E.replay("*BBR", "B", [1, 3]), null);
});

// An independent, deliberately simple reference. Walk by row and column,
// exploring every continuation. Results are signed distances to game end.
function exhaustive(rows, y, x, colour) {
  const scores = new Map();
  for (const [dy, dx] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) {
    const copy = rows.map(row => row.slice());
    let r = y + dy, c = x + dx;
    while (copy[r]?.[c] === colour) {
      copy[r][c] = ".";
      const replies = [...exhaustive(copy, r, c, colour === "B" ? "R" : "B").values()];
      const wins = replies.filter(score => score > 0);
      const score = wins.length ? -1 - Math.min(...wins) : 1 - Math.min(0, ...replies);
      scores.set(r * rows[0].length + c, score);
      r += dy;
      c += dx;
    }
  }
  return scores;
}

function compare(layout, colour, testMatching = false) {
  const rows = layout.split("/").map(row => row.split(""));
  const y = rows.findIndex(row => row.includes("*"));
  const x = rows[y].indexOf("*");
  rows[y][x] = ".";
  const expected = exhaustive(rows, y, x, colour);
  const p = E.parse(layout, colour);
  const actual = E.analyse(p);
  assert.equal(actual.length, expected.size, layout);
  for (const { to, plies, win } of actual) {
    assert.equal(win ? plies : -plies, expected.get(to), layout);
  }
  // With no search budget only short tactics and matching proofs remain.
  const limited = E.recommend(p, 0);
  for (const move of limited) {
    if (move.win !== null) assert.equal(move.win, expected.get(move.to) > 0, layout);
  }
  if (testMatching) {
    for (const move of limited) assert.equal(move.win, expected.get(move.to) > 0, layout);
    if (limited.length) assert.equal(limited[0].win, actual[0].win, layout);
  }
}

test("move generation and minimax agree with exhaustive play on all 2 × 3 positions", () => {
  for (let code = 0; code < 3 ** 5; code++) {
    const five = code.toString(3).padStart(5, "0").split("").map(i => ".BR"[i]);
    for (let i = 0; i < 6; i++) {
      const cells = five.slice();
      cells.splice(i, 0, "*");
      const layout = cells.slice(0, 3).join("") + "/" + cells.slice(3).join("");
      for (const colour of ["B", "R"]) compare(layout, colour);
    }
  }
});

test("a pairing can prove a win despite long slides, without claiming an exact distance", () => {
  const layout = "RBRBR/BRBRB/BB*BR/RRBBB";
  const position = E.parse(layout);
  assert.deepEqual(E.path(position, 10), [11, 10]);
  const limited = E.recommend(position, 0);
  assert.deepEqual(limited.filter(m => m.win && m.plies === null).map(m => m.to).sort((a, b) => a - b), [7, 11, 13, 17]);
  assert.equal(limited.at(-1).win, false);
  compare(layout, "B");
  compare(layout.replace(/[BR]/g, E.other), "R");
  const optimal = E.recommend(position);
  for (const r of [0, .3, .5, .9999]) {
    assert.ok([7, 11].includes(E.best(optimal, () => r)));
  }
  assert.equal(E.best([]), null);
});

test("a safe response can depend on which tile was just flipped", () => {
  // Two ways south. In the first puzzle the longer slide wins. In the
  // second puzzle it loses. Both answers can be proved without deep search.
  for (const [layout, shortWins] of [["RRRR/R*RR/RBRB/BBRB", false], ["RRRR/R*RB/BBRB/RBBR", true]]) {
    const moves = E.recommend(E.parse(layout), 0);
    assert.equal(moves.find(m => m.to === 9).win, shortWins);
    assert.equal(moves.find(m => m.to === 13).win, !shortWins);
    let rows = layout.split("/");
    for (let rotation = 0; rotation < 4; rotation++) {
      const rotated = rows.join("/");
      compare(rotated, "B");
      compare(rotated.replace(/[BR]/g, E.other), "R");
      rows = rows.map((_, i) => rows.map(row => row[i]).reverse().join(""));
    }
  }
});

test("the one-step matching shortcut agrees with exhaustive play on broken checkerboards", () => {
  for (let star = 0; star < 16; star++) {
    for (let hole = 0; hole < 16; hole++) {
      const grid = ["RBRB", "BRBR", "RBRB", "BRBR"].map(row => row.split(""));
      grid[hole >> 2][hole % 4] = ".";
      grid[star >> 2][star % 4] = "*";
      compare(grid.map(row => row.join("")).join("/"), (star + (star >> 2)) % 2 ? "R" : "B", true);
    }
  }
});

test("custom searches respect the budget, make legal suggestions and separate estimates from proofs", () => {
  const p = E.parse(boards[7][0]);
  assert.equal(E.analyse(p, Infinity, 0), null);
  const options = E.recommend(p, 0);
  assert.equal(options.length, 6);
  assert.ok(options.some(m => m.win === null && m.plies === null));
  assert.ok(options.every(m => E.play(p, m.to)));
  const checker = E.parse("RBRBRBRBR/BRBRBRBRB/RBRBRBRBR/BRBRBRBRB/RBRB*BRBR/BRBRBRBRB/RBRBRBRBR/BRBRBRBRB/RBRBRBRBR");
  assert.ok(E.recommend(checker).every(m => m.win === false));
});

test("all 72 openings offer real choices and a winning strategy for the advertised side", () => {
  const seen = new Set();
  for (const [size, layouts] of Object.entries(boards)) {
    assert.equal(layouts.length, 24);
    for (const [index, layout] of layouts.entries()) {
      assert.ok(!seen.has(layout));
      seen.add(layout);
      let p = E.parse(layout);
      assert.equal(p.width, Number(size));
      assert.equal(p.height, Number(size));
      const opening = E.analyse(p);
      assert.ok(opening.length >= 3, layout);
      assert.ok(opening.every(move => move.plies >= 4), layout);
      const winner = index % 2 ? "R" : "B";
      assert.equal(opening[0].win, winner === "B");
      for (let left = opening[0].plies; left; left--) {
        const legal = E.legalMoves(p);
        const best = E.recommend(p)[0];
        assert.equal(best.plies, left);
        assert.equal(best.win, p.turn === winner);
        for (const level of ["easy", "normal", "expert"]) {
          const move = E.choose(p, level, () => .67);
          assert.ok(legal.includes(move));
        }
        p = E.play(p, best.to);
      }
      assert.notEqual(p.turn, winner);
      assert.deepEqual(E.legalMoves(p), []);
    }
  }
  assert.equal(seen.size, 72);
});
