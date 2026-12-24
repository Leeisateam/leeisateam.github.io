// Run with Node. An optional path to a previous engine.js enables paired games.
//   git show HEAD:games/ice-tag/engine.js > /tmp/old-ice-tag.js  (before applying)
//   node scripts/test_ice_tag.js /tmp/old-ice-tag.js
'use strict';
const assert = require('node:assert/strict');
const current = require('../games/ice-tag/engine.js');
const previous = process.argv[2] && require(require('node:path').resolve(process.argv[2]));
const capture = new Map([[3,6],[5,14],[7,22],[9,30],[11,39],[13,48],[15,57],[17,66]]);

// Slow reference. Include Amber's pass and enumerate both steps on the actual
// grid, without packing, distance bounds or pruning Amber's directions.
function reference(e) {
  const memo = new Map();
  function endpoints(live, b, j) {
    let q = live;
    for (const c of [b, ...e.adj[b]]) {
      q &= starts(live & ~e.bits[c], c, j - 1);
    }
    return q;
  }
  function starts(live, b, j) {
    if (!j) return live;
    const key = [live, b, j].join('/');
    if (memo.has(key)) return memo.get(key);
    let m = endpoints(live, b, j);
    for (let k = 0; k < 2; ++k) {
      let next = m;
      for (const p of e.list(m)) next |= e.near[p];
      m = next & live;
    }
    memo.set(key, m);
    return m;
  }
  return {starts, endpoints};
}

function checkMasks(n, size) {
  const e = current.createEngine(n), ref = reference(e);
  const b = n*n - size - 1;
  const live = e.ALL & ~((1n << BigInt(b + 1)) - 1n);
  // Initialize the real solver on this island, including high board indices.
  e.solve({role:'runner', a:b+1, b, destroyed:e.ALL ^ live, budget:1});
  for (let i = 0; i < 7; ++i) {
    const mask = live & ~e.bits[b+1+i];
    for (let j = 1; j <= 5; ++j) {
      assert.equal(e.W(mask,b,j), ref.starts(mask,b,j));
      assert.equal(e.Q(mask,b,j), ref.endpoints(mask,b,j));
    }
  }
}
for (const size of [17,31,32,33,63,64,65,91]) checkMasks(17, size);

// Amber can close the last gap at F11. The west side survives 13 more
// rounds. The apparently attractive east side only survives 12.
{
  const e = current.createEngine(11);
  const rows = ['..........#','....#.....#','....#.....#','....##....#','....##....#','###########'];
  let destroyed = 0n;
  [...rows.join('')].forEach((ch,i) => { if (ch === '#') destroyed |= e.bits[i]; });
  const a = 5, b = 16, live = e.component(e.bits[a], e.ALL & ~destroyed & ~e.bits[b]);
  const reply = e.solve({role:'runner', a, b, destroyed, budget:1000});
  const good = e.Q(live,b,13);
  assert.ok(good & e.bits[3]);
  assert.ok(!(good & e.bits[7]));
  assert.ok(e.Q(live,b,12) & e.bits[7]);
  assert.ok(good & e.bits[reply.path.at(-1) ?? a]);
}

function play(n, chaser, runner, seed) {
  const e = chaser.createEngine(n), r = runner?.createEngine(n);
  let a = n*n >> 1, b = a, destroyed = 0n, proof = null;
  for (let complete = 0; complete < capture.get(n); ++complete) {
    const request = {a,b,destroyed,complete};
    const live = e.ALL & ~destroyed & ~e.bits[b];
    if (r) {
      const {path} = r.solve({...request, role:'runner', budget:60});
      assert.ok(path.length <= 2);
      for (const p of path) {
        assert.ok(e.adj[a].includes(p) && (live & e.bits[p]));
        a = p;
      }
    } else {
      // Choose a uniformly random safe destination, if one exists.
      const moves = [...e.pathsForRunner(a,b,live).keys()];
      const safe = moves.filter(p => e.dist(p,b) > 1);
      const options = safe.length ? safe : moves;
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      a = options[Math.floor(options.length * seed / 2**32)];
    }
    assert.notEqual(a,b);
    const budget = chaser === previous ? (n <= 5 ? 725 : 550) : 60;
    const result = e.solve({...request, a, role:'chaser', proof, budget});
    const [c] = result.path;
    assert.ok(e.adj[b].includes(c) || c === b);
    if (c === a) return complete + 1;
    assert.ok(result.certified && result.proof);
    proof = result.proof;
    destroyed |= e.bits[b];
    b = c;
  }
  assert.fail('Exceeded the certified capture round on ' + n + 'x' + n);
}

for (const [n,round] of capture) {
  assert.equal(play(n, current, current), round);
  if (previous) assert.equal(play(n, previous, current), round);
}
console.log('Survival masks, closing gap and all eight capture scores passed.');

if (previous) {
  let earlier = 0, same = 0, later = 0, saved = 0;
  for (const n of capture.keys()) {
    if (n < 7) continue;
    for (let seed = 1; seed <= 120; ++seed) {
      const before = play(n, previous, null, seed);
      const after = play(n, current, null, seed);
      saved += before - after;
      if (after < before) earlier++;
      else if (after > before) later++;
      else same++;
    }
  }
  console.log('Paired Amber results', {earlier, same, later, saved});
}
