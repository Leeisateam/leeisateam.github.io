// Run with node --test tests/crossing-lanes-engine.test.js
const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
require("../games/crossing-lanes/engine.js");
const engine = globalThis.CrossingEngine;

// A deliberately simple reference search using the public rules. No move
// masks, alpha-beta windows, hashes or heuristic scores.
const answers = new Map();
function reference(p) {
  const key = JSON.stringify(p);
  if (answers.has(key)) return answers.get(key);
  const moves = engine.legalMoves(p).map(lane => {
    const reply = reference(engine.advance(p, lane));
    return { lane, win: !reply.win, plies: 1 + reply.plies };
  });
  const win = moves.some(move => move.win);
  const lengths = moves.filter(move => move.win === win).map(move => move.plies);
  const plies = win ? Math.min(...lengths) : Math.max(0, ...lengths);
  const lanes = moves.filter(move => move.win === win && move.plies === plies).map(move => move.lane);
  const result = { win, plies, lanes };
  answers.set(key, result);
  return result;
}

function checkProof(p, result, allBest = false) {
  const expected = reference(p);
  assert.equal(result.exact, true);
  assert.equal(result.score > 0, expected.win);
  assert.equal(result.plies, expected.plies);
  if (expected.plies) assert.ok(expected.lanes.includes(result.lane));
  else assert.equal(result.lane, null);
  if (allBest) assert.deepEqual(result.bestLanes, expected.lanes);
}

test("all valid boards through 4 × 4, including unbalanced editor positions", () => {
  for (let n = 2; n <= 4; n++) {
    const vectors = Array.from({ length: n ** (n - 1) }, (_, code) =>
      [0, ...Array.from({ length: n - 1 }, (_, i) => Math.floor(code / n ** i) % n)]);
    for (const blue of vectors) for (const red of vectors) for (const turn of [0, 1]) {
      const p = { n, blue, red, turn };
      if (!engine.validPosition(p)) continue;
      for (const allBest of [false, true]) {
        checkProof(p, engine.pick(p, { solve: true, allBest, budget: 5000 }), allBest);
        const limited = engine.pick(p, { depth: 4, allBest, budget: 5000 });
        if (limited.exact) checkProof(p, limited, allBest);
        else {
          assert.equal(limited.plies, null);
          assert.equal(limited.bestLanes, undefined);
        }
      }
    }
  }
});

test("normal starts and their transposes agree with the puzzle", () => {
  for (const [n, blueWins, plies] of [[5, false, 26], [6, true, 35]]) {
    const p = engine.initial(n);
    const result = engine.pick(p, { solve: true, budget: 15000 });
    assert.equal(result.exact, true);
    assert.equal(result.score > 0, blueWins);
    assert.equal(result.plies, plies);
    assert.equal(result.lane, 1);
    const next = engine.advance(p, result.lane);
    const swapped = { n, blue: next.red, red: next.blue, turn: 1 - next.turn };
    for (const q of [next, swapped]) {
      const reply = engine.pick(q, { solve: true, budget: 15000 });
      assert.equal(reply.exact, true);
      assert.equal(reply.plies, plies - 1);
      assert.equal(reply.score > 0, !blueWins);
    }
  }
});

test("guide positions include a winning release and a tie between longest defenses", () => {
  for (const [size, line, lane, plies] of [[5, "22233333", 2, 17], [4, "12223333", 3, 3], [5, "1222", 1, 22]]) {
    const p = engine.loadHistory(size, Array.from(line, Number)).positions.at(-1);
    const result = engine.pick(p, { solve: true, budget: 5000 });
    checkProof(p, result);
    assert.equal(result.lane, lane);
    assert.equal(result.plies, plies);
    checkProof(p, engine.pick(p, { solve: true, allBest: true, budget: 5000 }), true);
  }
});

test("hints keep every immediate win on a large custom board", () => {
  const p = engine.initial(9);
  p.red.fill(8, 1);
  const result = engine.pick(p, { allBest: true, depth: 1 });
  assert.equal(result.plies, 1);
  assert.deepEqual(result.bestLanes, [1, 2, 3, 4, 5, 6, 7]);
});

test("a short deadline in the offline worker leaves a legal, completed iteration", () => {
  let clock = 0, request, response;
  vm.runInNewContext(engine.workerSource(), {
    performance: { now: () => clock++ },
    addEventListener: (_, handle) => { request = handle; },
    postMessage: data => { response = data.result; }
  });
  for (const n of [9, 6, 8, 7]) {
    const p = engine.initial(n);
    const before = JSON.stringify(p);
    request({ data: { position: p, options: { solve: true, allBest: true, budget: 15 } } });
    assert.equal(JSON.stringify(p), before);
    assert.ok(engine.legalMoves(p).includes(response.lane));
    assert.equal(response.exact, false);
    assert.equal(response.bestLanes, undefined);
    assert.ok(response.depth > 0);
    const sameDepth = engine.pick(p, { depth: response.depth, budget: 5000 });
    assert.equal(response.score, sameDepth.score);
  }
});
