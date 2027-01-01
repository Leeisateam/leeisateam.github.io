"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { graph, sample, examples } = require("../problems/11/walk/engine.js");

const legal = {
  four: (x, y) => x + y === 1,
  king: (x, y) => Math.max(x, y) === 1,
  knight: (x, y) => x * y === 2
};

test("each graph offers every legal destination exactly once", () => {
  for (const n of [3, 5, 7, 9, 15, 25]) {
    const centre = (n * n - 1) / 2;
    for (const [piece, allowed] of Object.entries(legal)) {
      const edges = graph(n, piece);
      for (let a = 0; a < n * n; a++) {
        const expected = [];
        for (let b = 0; b < n * n; b++) {
          if (a === centre || b === centre) continue;
          const dx = Math.abs(a % n - b % n);
          const dy = Math.abs(Math.floor(a / n) - Math.floor(b / n));
          if (allowed(dx, dy)) expected.push(b);
        }
        assert.deepEqual(edges[a].map(e => e.to).sort((x, y) => x - y), expected);
      }
    }
  }
});

// Count signed crossings of the positive horizontal ray independently of
// the engine's polar angles. Use a half-open interval at axis vertices.
function crossings(path, n) {
  const m = (n - 1) / 2;
  const x = i => i % n - m;
  const y = i => Math.floor(i / n) - m;
  let winding = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const cross = x(a) * y(b) - x(b) * y(a);
    if (y(a) <= 0 && y(b) > 0 && cross > 0) winding++;
    if (y(a) > 0 && y(b) <= 0 && cross < 0) winding--;
  }
  return winding;
}

test("the illustrated walks and their reversals are legal first returns", () => {
  for (const [name, count] of Object.entries({ lap: 1, cancel: 0, star: 3 })) {
    const { n, piece, path } = examples[name];
    const edges = graph(n, piece);
    for (const route of [path, [...path].reverse()]) {
      const recorded = [0];
      const result = sample(edges, recorded, () => {
        const choices = edges[recorded.at(-1)];
        const index = choices.findIndex(e => e.to === route[recorded.length]);
        assert.ok(index >= 0);
        return (index + 0.5) / choices.length;
      });
      assert.deepEqual(recorded, route);
      assert.equal(result, crossings(route, n));
      assert.equal(result, route === path ? count : -count || 0);
    }
  }
});

test("random walks stop on their first return and agree with ray crossings", () => {
  let state = 11;
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2 ** 32;
  }
  for (const n of [3, 5, 25]) {
    for (const piece of Object.keys(legal)) {
      const edges = graph(n, piece);
      for (let i = 0; i < 100; i++) {
        const path = [0];
        const result = sample(edges, path, random);
        assert.ok(path.length >= 3);
        assert.equal(path.indexOf(0, 1), path.length - 1);
        assert.equal(result, crossings(path, n));
        if (n === 3 && piece === "knight") assert.ok([0, 3].includes(Math.abs(result)));
        if (n === 3 && piece === "four") assert.ok(Math.abs(result) <= 1);
      }
    }
  }
});
