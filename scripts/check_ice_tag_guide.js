// Run from the repository root with node scripts/check_ice_tag_guide.js.
// Check the article's upper bounds against every legal runner endpoint.
// This deliberately tests proofChaser with immediate captures and no tactical
// substitutions. It does not assume the engine's runner chooses good moves.
'use strict';
const assert = require('node:assert/strict');
const { createEngine, proofChaser } = require('../games/ice-tag/engine.js');

function checkPolicy(n, bound) {
  const e = createEngine(n);
  const center = n*n >> 1;
  let states = [{ b:center, water:0n, proof:null, runners:new Map([[center, 1n]]) }];
  let groups = 0;
  for (let round = 1; round <= bound; round++) {
    const next = new Map();
    let caught = 0n;
    for (const { b, water, proof, runners } of states) {
      groups++;
      const live = e.ALL & ~water & ~e.bits[b];
      // Multiple routes to the same endpoint count as one choice. Count each
      // distinct sequence of endpoints once, even after histories coalesce.
      const endpoints = new Map();
      for (const [a, count] of runners) {
        // Expand twice, allowing the first step from the shared center.
        const one = e.near[a] & live;
        let destinations = one;
        for (const p of e.list(one)) destinations |= e.near[p] & live;
        assert.ok(destinations);
        for (const p of e.list(destinations)) {
          endpoints.set(p, (endpoints.get(p) || 0n) + count);
        }
      }
      for (const [a, count] of endpoints) {
        if (e.dist(a,b) === 1) { caught += count; continue; }
        const reply = proofChaser(n, a, b, water, proof, round - 1);
        assert.ok(reply?.proof, 'Missing policy branch on ' + n + ' in round ' + round);
        const c = reply.path[0];
        assert.ok(Number.isInteger(c) && c >= 0 && c < n*n && e.dist(b,c) <= 1);
        const melted = water | e.bits[b];
        const key = JSON.stringify([c, String(melted), reply.proof]);
        if (!next.has(key)) next.set(key, { b:c, water:melted, proof:reply.proof, runners:new Map() });
        const dest = next.get(key).runners;
        dest.set(a, (dest.get(a) || 0n) + count);
      }
    }
    states = [...next.values()];
    if (!states.length) {
      assert.equal(round, bound);
      assert.ok(caught > 0n);
      return { groups, lastRoundHistories:String(caught) };
    }
  }
  assert.fail('A runner survived the claimed capture bound');
}

for (const [i, bound] of [6,14,22,30,39,48,57,66].entries()) {
  const n = 2*i + 3, m = i + 1;
  const e = createEngine(n);
  const rectangleBound = 3*m + e.rect[m][n];
  assert.equal(rectangleBound, [6,14,22,31,40,49,58,68][i]);
  const result = checkPolicy(n, bound);
  if (n === 9) {
    assert.equal(result.groups,83);
    assert.equal(result.lastRoundHistories,'5959546575357785861437460');
  }
  if (n === 17) {
    assert.equal(result.groups,407);
    assert.equal(result.lastRoundHistories.length,64);
  }
  console.log(n, rectangleBound, bound, result);
}

// Verify the live 3 by 3 examples, including the special opening.
{
  const e = createEngine(3);
  const ring = e.ALL & ~e.bits[4], cut = ring & ~e.bits[1];
  assert.deepEqual(e.list(e.Q(ring,4,5)), [0,2,6,8]);
  assert.equal(e.Q(ring,4,6), 0n);
  assert.deepEqual(e.list(e.Q(cut,1,4)), [3,5,6,7,8]);
  for (const j of [2,3]) {
    assert.deepEqual(e.list(e.Q(cut,4,j)), [6,8]);
    assert.equal(e.W(cut,4,j), cut);
  }
  assert.equal(e.W(cut,4,4), 0n);
  const r = createEngine(9).rect;
  const costs = Array.from({length:9}, (_,k) => k + 4 + Math.max(r[k][3], r[8-k][4]));
  assert.deepEqual(costs, [21,21,20,19,19,19,21,24,26]);
}

// Audit the puzzle maps for every horizon. A short solve initializes the
// local numbering. The W and Q queries below run without a time budget.
{
  const e = createEngine(11);
  const a = 5, b = 16;
  const rows = ['..........#','....#.....#','....#.....#','....##....#','....##....#','###########'];
  let water = 0n;
  [...rows.join('')].forEach((tile,p) => { if (tile === '#') water |= e.bits[p]; });
  for (const extra of [27,38,49]) {
    const destroyed = (water | e.bits[27]) & ~e.bits[extra];
    const live = e.component(e.bits[a], e.ALL & ~destroyed & ~e.bits[b]);
    e.solve({a,b,role:'runner',destroyed,budget:1});
    const split = live & ~e.bits[a];
    const west = e.component(e.bits[3],split), east = e.component(e.bits[7],split);
    assert.equal(e.list(west).length,21);
    assert.equal(e.list(east).length,21);
    assert.equal(west & east,0n);
    const safe = live & ~e.near[b];
    assert.equal(e.list(safe).length,extra === 27 ? 40 : 41);
    for (let j = 1; j <= 12; j++) assert.equal(e.Q(live,b,j),safe);
    const east13 = [6,7,8,9,18,19,20,29,30].reduce((m,p) => m | e.bits[p],0n);
    assert.equal(e.Q(live,b,13), extra === 38 ? west | east13 : west);
    assert.equal(e.Q(live,b,14),0n);
    if (extra === 27) {
      assert.equal(e.pathsForRunner(3,a,split).size,7);
      assert.equal(e.pathsForRunner(7,a,split).size,8);
      const options = [...e.pathsForRunner(a,b,live).keys()].filter(p => safe & e.bits[p]);
      const plans = e.makePlans(b,live,options);
      assert.equal(plans.length,91);
      for (const [p,expected] of [[3,13.706],[7,13.802]]) {
        const scores = plans.map(({p:path}) => e.planValues(path,live,b,[p])[0] + 0.002*path.length);
        assert.ok(Math.abs(Math.min(...scores) - expected) < 0.0001);
      }
    }
  }
}
console.log('Guide examples passed.');
