// All coordinates start at A1 in the lower left. Positions, including the
// starting squares, are removed from the pool of fresh tiles as soon as used.
(() => {
  'use strict';

  function createBoard(w, h) {
    const n = w * h;
    const steps = Array.from({length: n}, (_, i) => [
      i % w < w - 1 ? i + 1 : -1, i + w < n ? i + w : -1,
      i % w ? i - 1 : -1, i >= w ? i - w : -1
    ]);
    const adj = steps.map(row => row.filter(x => x >= 0));
    const color = adj.map((_, i) => (i % w + Math.floor(i / w)) & 1);
    const distA = new Int16Array(n), distB = new Int16Array(n);
    const queue = new Uint16Array(n);

    function choices(free, p) {
      return adj[p].filter(v => free[v]);
    }
    function degree(free, p) {
      let count = 0;
      for (const v of adj[p]) count += free[v];
      return count;
    }
    // Simultaneous territory estimates need both shortest-path maps. A tie
    // belongs to the player moving next. Count liberties and narrow exits too.
    function flood(free, p, dist) {
      let end = 1;
      queue[0] = p;
      dist.fill(1000);
      dist[p] = 0;
      for (let i = 0; i < end; i++) {
        const v = queue[i];
        for (const z of adj[v]) {
          if (free[z] && dist[z] === 1000) {
            dist[z] = dist[v] + 1;
            queue[end++] = z;
          }
        }
      }
    }
    function evaluate(free, a, b) {
      flood(free, a, distA);
      flood(free, b, distB);
      let score = 0, shared = false;
      for (let i = 0; i < n; i++) {
        if (!free[i]) continue;
        const x = distA[i], y = distB[i];
        if (x === 1000 && y === 1000) continue;
        if (x < 1000 && y < 1000) shared = true;
        const sign = x <= y ? 1 : -1;
        score += sign * (10 + Math.max(0, 4 - Math.min(x, y)));
        if (degree(free, i) < 2) score -= sign * 4;
      }
      score += 6 * (degree(free, a) - degree(free, b));
      return {score, shared};
    }
    // A legal answer is always ready on the main thread, including if the
    // browser blocks workers or hasn't yet scheduled the first search.
    function quick(free, a, b) {
      let move = -1, score = -Infinity;
      for (const v of adj[a]) {
        if (!free[v]) continue;
        free[v] = 0;
        const value = !degree(free, b) ? 30000 : !degree(free, v) ? -30000 :
          -evaluate(free, b, v).score;
        free[v] = 1;
        if (value > score) { move = v; score = value; }
      }
      return {move, score, depth: 0};
    }
    return {w, h, n, steps, adj, choices, color, degree, evaluate, quick};
  }

  // The worker is embedded so the game works directly from a local folder.
  function think(createBoard) {
    let engine, epoch = 0;

    function solver(w, h) {
      const {n, adj, color, choices, degree, evaluate} = createBoard(w, h);
      const table = new Map();
      const bits = adj.map((_, i) => 1n << BigInt(i + 16));
      const xs = adj.map((_, i) => i % w), ys = adj.map((_, i) => Math.floor(i / w));
      const mark = new Int32Array(n), queue = new Uint16Array(n);
      const WIN = 30000, INF = 32000, timeout = {};
      let free, deadline, ticks, stamp = 0, rootMove, remain;

      function tick() {
        if ((++ticks & 127) === 0 && performance.now() >= deadline) throw timeout;
      }

      // A path must stay in one component after the next step. Its colors
      // alternate, so it can use at most one extra square of the other color.
      function upper(p) {
        let best = 0;
        stamp++;
        for (const start of adj[p]) {
          if (!free[start] || mark[start] === stamp) continue;
          mark[start] = stamp;
          queue[0] = start;
          let same = 0, end = 1;
          for (let i = 0; i < end; i++) {
            const v = queue[i];
            if (color[v] === color[p]) same++;
            for (const z of adj[v]) {
              if (free[z] && mark[z] !== stamp) {
                mark[z] = stamp;
                queue[end++] = z;
              }
            }
          }
          best = Math.max(best, Math.min(2 * same + 1, 2 * (end - same)));
        }
        return best;
      }

      // With no common ice, the players are racing along independent paths.
      // Try low-degree exits first and prune against the checkerboard bound.
      function longest(p, budget) {
        const cap = upper(p);
        let length = 0, move = -1;
        function walk(v, depth, first) {
          tick();
          if (depth > length) { length = depth; move = first; }
          if (length === cap || --budget < 0) return;
          const options = choices(free, v);
          if (options.length > 1) {
            if (depth + upper(v) <= length) return;
            options.sort((a, b) => degree(free, a) - degree(free, b));
          }
          for (const u of options) {
            free[u] = 0;
            walk(u, depth + 1, depth ? first : u);
            free[u] = 1;
            if (length === cap || budget < 0) break;
          }
        }
        walk(p, 0, -1);
        return {length, move, cap: budget >= 0 ? length : cap};
      }

      // If B can mirror every reachable square across a line halfway
      // between A and B, A cannot escape across that line or outlast B.
      function mirrored(a, b) {
        if (color[a] === color[b] || (xs[a] !== xs[b] && ys[a] !== ys[b])) return false;
        const vertical = xs[a] === xs[b], axis = vertical ? ys : xs;
        const sum = axis[a] + axis[b], side = Math.sign(axis[b] - axis[a]);
        let end = 1;
        queue[0] = a;
        mark[a] = ++stamp;
        for (let i = 0; i < end; i++) {
          for (const z of adj[queue[i]]) {
            if (!free[z] || mark[z] === stamp) continue;
            mark[z] = stamp;
            const delta = sum - 2 * axis[z];
            if (delta * side < 0) continue;
            const image = sum - axis[z];
            if (image < 0 || image >= (vertical ? h : w) || !free[z + delta * (vertical ? w : 1)]) return false;
            queue[end++] = z;
          }
        }
        return true;
      }

      function value(a, b, depth, alpha, beta, mask, ply) {
        tick();
        const win = WIN + remain - ply;
        if (!degree(free, a)) return -win;
        if (!degree(free, b)) return win - 1;
        if (ply && mirrored(a, b)) return -WIN;
        if (!depth) {
          const estimate = evaluate(free, a, b);
          if (estimate.shared) return estimate.score;
          const x = upper(a), y = upper(b);
          if (Math.max(x, y) > 20) return (x - y) * 12 - 5;
          const us = longest(a, 36), them = longest(b, 36);
          if (us.length > them.cap) return WIN;
          if (them.length >= us.cap) return -WIN;
          return (us.length - them.length) * 12 - 5;
        }

        // Exact key: the free-square bit set plus two ordered 8-bit positions.
        const key = mask | BigInt(a * 256 + b);
        const hit = table.get(key);
        if (hit && hit.depth >= depth && ply) {
          if (hit.bound === 0 || (hit.bound > 0 ? hit.score >= beta : hit.score <= alpha)) return hit.score;
        }
        const start = alpha;
        const moves = choices(free, a);
        if (moves.length > 1) {
          const order = v => v === hit?.move ? 1000 :
            degree(free, v) * 3 - Math.abs(xs[v] - xs[b]) - Math.abs(ys[v] - ys[b]);
          moves.sort((i, j) => order(j) - order(i));
        }
        let best = -INF, move = moves[0];
        for (const v of moves) {
          free[v] = 0;
          const score = -value(b, v, depth - 1, -beta, -alpha, mask ^ bits[v], ply + 1);
          free[v] = 1;
          if (score > best) { best = score; move = v; }
          if (score > alpha) alpha = score;
          if (alpha >= beta) break;
        }
        if (!ply) rootMove = move;
        if (table.size > 185000) table.clear();
        if (!hit || depth >= hit.depth) {
          table.set(key, {depth, move, score: best, bound: best <= start ? -1 : best >= beta ? 1 : 0});
        }
        return best;
      }

      function search(state, limit, ms, report) {
        // A timeout unwinds recursion without restoring this disposable copy.
        free = state.free.slice();
        const {a, b} = state;
        deadline = performance.now() + ms;
        ticks = 0;
        remain = 0;
        let mask = 0n;
        for (let i = 0; i < n; i++) if (free[i]) { mask |= bits[i]; remain++; }
        if (!degree(free, a)) return true;
        if (!degree(free, b)) {
          report({move: choices(free, a)[0], score: WIN, depth: 1});
          return true;
        }
        try {
          if (!evaluate(free, a, b).shared && limit >= 5) {
            for (let cap = 256; cap <= 16777216; cap *= 4) {
              const us = longest(a, cap), them = longest(b, cap);
              const win = us.length > them.cap, lost = them.length >= us.cap;
              const score = win ? WIN : lost ? -WIN : (us.length - them.length) * 12 - 5;
              report({move: us.move, depth: cap, score});
              if (win || (lost && us.cap === us.length)) return true;
            }
            return false;
          }
          for (let depth = 1; depth <= Math.min(remain, limit); depth++) {
            const score = value(a, b, depth, -INF, INF, mask, 0);
            report({move: rootMove, score, depth});
            if (Math.abs(score) >= WIN) return true;
          }
          return true;
        } catch (error) {
          if (error !== timeout) throw error;
          return false;
        }
      }
      return {search, w, h};
    }

    self.onmessage = ({data}) => {
      const run = ++epoch;
      if (data.stop) return;
      const {id, w, h, tasks, limit, pondering} = data;
      // A reduced difficulty must not inherit deeper analysis from the
      // evaluation bar or a stronger player in a previous turn.
      if (!engine || engine.w !== w || engine.h !== h || engine.limit !== limit) {
        engine = {...solver(w, h), limit};
      }
      // Cycle through each possible human destination. Yield between searches
      // so a real move can take priority over a speculative branch.
      const slices = pondering ? [22, 65, 155, 340, 700] : [188];
      let round = 0, index = 0;
      function next() {
        if (epoch !== run || !tasks.length || round >= slices.length) return;
        const state = tasks[index];
        const done = engine.search(state, limit, slices[round], result => {
          if (result.depth > (state.depth || 0)) {
            state.depth = result.depth;
            self.postMessage({id, target: state.target, ...result});
          }
        });
        if (done) tasks.splice(index, 1);
        else index++;
        if (index >= tasks.length) { index = 0; round++; }
        if (tasks.length && round < slices.length) setTimeout(next, 0);
      }
      next();
    };
  }

  function newWorker() {
    const script = '(' + think.toString() + ')(' + createBoard.toString() + ');';
    const url = URL.createObjectURL(new Blob([script], {type: 'text/javascript'}));
    try { return new Worker(url); }
    finally { URL.revokeObjectURL(url); }
  }

  window.IceDuelEngine = {createBoard, newWorker};
})();
