// Run from the repository root with node --test games/ice-duel/engine.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('./engine.js');
require('./match.js');
const {createBoard, createSolver} = window.IceDuelEngine;
const {create, firstPlayer, opening} = window.IceDuelMatch;

function solve(engine, state, depth = 225) {
  const before = state.free.slice();
  let result;
  engine.search(state, depth, Infinity, r => { result = r; });
  assert.deepEqual(state.free, before);
  return result;
}

test('match exhaustive minimax at every reachable small-board position', () => {
  for (const [w, h] of [[1, 7], [3, 3], [3, 5], [4, 4]]) {
    const board = createBoard(w, h), solver = createSolver(board);
    const free = new Uint8Array(w * h).fill(1);
    free[0] = free[w * h - 1] = 0;
    function winning(a, b) {
      const neighbours = [a - w, a + w];
      if (a % w) neighbours.push(a - 1);
      if (a % w < w - 1) neighbours.push(a + 1);
      const legal = neighbours.filter(v => free[v]);
      if (!legal.length) return false;
      const wins = legal.filter(v => {
        free[v] = 0;
        const win = !winning(b, v);
        free[v] = 1;
        return win;
      });
      const result = solve(solver, {a, b, free});
      assert.ok(legal.includes(result.move));
      assert.equal(result.score, wins.length ? 30000 : -30000);
      if (wins.length) assert.ok(wins.includes(result.move));
      return wins.length > 0;
    }
    assert.equal(winning(0, w * h - 1), opening(w, h) === 0);
  }
});

test('a safe cut beats the tempting move along the bottom row', () => {
  const board = createBoard(5, 5);
  // A1 is at bottom left. Only E2 wins for A, even though the one-ply
  // territory score favours D1.
  const cells = ['.....', '.B..#', '###..', '.#...', '....A'].reverse().join('');
  const state = {a: cells.indexOf('A'), b: cells.indexOf('B'),
    free: Uint8Array.from(cells, c => Number(c === '.'))};
  const result = solve(createSolver(board), state, 4);
  assert.equal(result.move, 9);
  assert.equal(result.score, 30000);
});

test('a split race counts only one branch and ties go to the second player', () => {
  // A has to choose between the two ends of its row.
  const engine = createSolver(createBoard(9, 1));
  const free = Uint8Array.of(1, 1, 0, 1, 1, 0, 1, 1, 0);
  assert.equal(solve(engine, {a: 2, b: 8, free}).score, -30000);
  free[6] = 0;
  assert.equal(solve(engine, {a: 2, b: 8, free}).score, 30000);
});

test('a timeout leaves the original state and the next search intact', () => {
  const board = createBoard(15, 15), engine = createSolver(board);
  const free = new Uint8Array(board.n).fill(1);
  free[0] = free[224] = 0;
  const state = {a: 0, b: 224, free}, before = free.slice();
  assert.equal(engine.search(state, 225, 0, () => {}), false);
  assert.deepEqual(free, before);
  free[1] = 0;
  assert.ok([209, 223].includes(solve(engine, {a: 224, b: 1, free}, 4).move));
});

test('Auto keeps the known turn orders and undo restores a rotating reply', () => {
  assert.equal(opening(9, 15), 0);
  assert.equal(opening(13, 11), 0);
  assert.equal(opening(11, 15), null);
  assert.equal(opening(13, 13), null);
  for (const human of [0, 1]) {
    const options = {w: 6, h: 5, first: 'auto', mode: 'solo', human};
    assert.equal(firstPlayer(options), human ^ 1);
    assert.equal(firstPlayer({...options, w: 7}), human);
    const g = create(options);
    g.move(g.legal()[0]);
    const expected = g.board.n - 1 - g.p[g.first];
    assert.equal(g.prescribed(), expected);
    g.move(g.legal().find(v => v !== expected));
    assert.equal(g.knownWinner(), null);
    g.undo();
    assert.equal(g.prescribed(), expected);
    while (!g.finished()) assert.ok(g.move(g.turn === human ? g.prescribed() : g.legal()[0]));
    assert.equal(g.knownWinner(), human);
  }
});
