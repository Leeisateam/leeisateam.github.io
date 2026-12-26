// Coordinates start at A1 in the lower left. The two heads, like the
// melted tiles, are already excluded from free.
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
    const owner = new Int8Array(n), queue = new Uint8Array(n);

    function choices(free, p) {
      return adj[p].filter(v => free[v]);
    }
    function degree(free, p) {
      let count = 0;
      for (const v of adj[p]) count += free[v];
      return count;
    }

    // A single breadth-first wave from both heads gives equal-distance
    // tiles to the player about to move. Count usable alternating colours,
    // exits and dead ends within each player's territory.
    function evaluate(free, a, b) {
      let end = 2, shared = false, links = 0, tips = 0;
      let sizeA = 0, sameA = 0, sizeB = 0, sameB = 0;
      owner.fill(0);
      owner[a] = 1;
      owner[b] = -1;
      queue[0] = a;
      queue[1] = b;
      for (let i = 0; i < end; i++) {
        const v = queue[i], side = owner[v];
        let exits = 0;
        for (const z of adj[v]) {
          if (!free[z]) continue;
          if (!owner[z]) {
            owner[z] = side;
            queue[end++] = z;
          }
          if (owner[z] === side) exits++;
          else shared = true;
        }
        links += exits * side;
        if (i < 2) continue;
        if (exits < 2) tips += side;
        if (side > 0) {
          sizeA++;
          if (color[v] === color[a]) sameA++;
        } else {
          sizeB++;
          if (color[v] === color[b]) sameB++;
        }
      }
      const capA = Math.min(2 * sameA + 1, 2 * (sizeA - sameA));
      const capB = Math.min(2 * sameB + 1, 2 * (sizeB - sameB));
      const score = 9 * (capA - capB) + links - 4 * tips + 6 * (degree(free, a) - degree(free, b)) - 5;
      return {score, shared, capA, capB};
    }

    // Always keep a legal reply on the UI thread, even without a worker.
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

  function createSolver(board) {
    const {n, w, h, adj, steps, color, degree, evaluate} = board;
    const WIN = 30000, timeout = {};
    const xs = adj.map((_, i) => i % w), ys = adj.map((_, i) => Math.floor(i / w));
    const exits = new Uint8Array(n);
    const queue = new Uint8Array(n), seen = new Int32Array(n);
    let free, deadline, ticks, stamp = 0, rootMove, remain;

    function tick() {
      if ((++ticks & 63) === 0 && performance.now() >= deadline) throw timeout;
    }

    // A fixed-size transposition table survives turns and time slices. The
    // incremental hash only picks a slot. Check every bit before reusing a
    // result, particularly one that can put "forced win" on the screen.
    const slots = 1 << 17, words = Math.ceil(n / 32);
    const masks = new Uint32Array(slots * words), mask = new Uint32Array(words);
    const heads = new Uint16Array(slots), scores = new Int16Array(slots);
    const depths = new Uint8Array(slots), bounds = new Int8Array(slots);
    const moves = new Uint8Array(slots), keys = new Int32Array(n);
    let seed = 123456789;
    for (let i = 0; i < n; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      keys[i] = seed;
    }
    function matches(slot, pair) {
      if (heads[slot] !== pair) return false;
      for (let i = 0; i < words; i++) {
        if (masks[slot * words + i] !== mask[i]) return false;
      }
      return true;
    }
    function store(slot, pair, depth, move, score, bound) {
      masks.set(mask, slot * words);
      heads[slot] = pair;
      scores[slot] = score;
      depths[slot] = depth;
      moves[slot] = move;
      bounds[slot] = bound;
    }
    function setFree(v, bit) {
      free[v] = bit;
      mask[v >> 5] ^= 1 << (v & 31);
      for (const z of adj[v]) exits[z] += bit ? 1 : -1;
    }

    // Bound a solo walk using articulation points. Inside a biconnected
    // block we relax the walk to any alternating sequence of colours. A
    // path leaving the block through a cut vertex cannot get back, so only
    // the longest of its child branches can be added.
    const order = new Uint16Array(n), low = new Uint16Array(n);
    const size = new Uint8Array(n), black = new Uint8Array(n), tail = new Uint8Array(n);
    let clock;
    function visit(v, parent) {
      order[v] = low[v] = ++clock;
      let count = 1, dark = color[v], extra = 0;
      for (const z of adj[v]) {
        if (!free[z] || z === parent) continue;
        if (order[z]) {
          low[v] = Math.min(low[v], order[z]);
          continue;
        }
        visit(z, v);
        low[v] = Math.min(low[v], low[z]);
        if (low[z] >= order[v]) {
          const same = color[v] ? black[z] : size[z] - black[z];
          const cap = Math.min(2 * same + 1, 2 * (size[z] - same));
          extra = Math.max(extra, cap + tail[z]);
        } else {
          count += size[z];
          dark += black[z];
          extra = Math.max(extra, tail[z]);
        }
      }
      size[v] = count;
      black[v] = dark;
      tail[v] = extra;
    }
    function upper(p) {
      order.fill(0);
      clock = 0;
      // Include back edges to the starting head in the low-link test.
      free[p] = 1;
      visit(p, -1);
      free[p] = 0;
      return tail[p];
    }

    // A legal walk is a lower bound. Spend a limited number of extra
    // branches trying to close the gap, starting with low-degree exits.
    const lines = new Uint8Array(n * 4);
    function longest(p, cap, budget) {
      // Allow a walk down every first exit. A small, highly branching
      // room must not consume the whole budget before we try a larger one.
      const allowance = Math.ceil(budget / Math.max(1, exits[p]));
      let length = 0, move = -1, left, exhausted = false;
      function walk(v, depth, first) {
        tick();
        if (depth > length) { length = depth; move = first; }
        if (length === cap || !exits[v]) return;
        if (exits[v] > 1 && depth < length && depth + upper(v) <= length) return;
        const start = depth * 4;
        let end = start;
        for (const z of adj[v]) {
          if (!free[z]) continue;
          let i = end++;
          while (i > start && exits[lines[i - 1]] > exits[z]) {
            lines[i] = lines[i - 1];
            i--;
          }
          lines[i] = z;
        }
        for (let i = start; i < end; i++) {
          if (!depth) left = allowance;
          else if (i > start && --left < 0) {
            exhausted = true;
            return;
          }
          const z = lines[i];
          setFree(z, 0);
          walk(z, depth + 1, depth ? first : z);
          setFree(z, 1);
          if (length === cap || (depth && left < 0)) return;
        }
      }
      walk(p, 0, -1);
      return {length, move, cap: exhausted ? cap : length};
    }

    // Once split, there is no point enumerating interleavings. The player
    // to move needs a strictly longer path. An unfinished search proves a
    // result only when a witnessed path beats the other side's upper bound.
    function race(a, b, budget, estimate) {
      // Greedy walks often settle a lopsided race against the cheap
      // colour bounds from the territory flood.
      const {capA, capB} = estimate;
      if (capA > capB) {
        if (longest(a, capB + 1, 0).length > capB) return WIN;
      } else if (longest(b, capA, 0).length >= capA) return -WIN;
      const us = longest(a, upper(a), budget);
      if (us.length > capB) return WIN;
      const them = longest(b, upper(b), budget);
      return compare(us, them);
    }
    function compare(us, them) {
      if (us.length > them.cap) return WIN;
      if (them.length >= us.cap) return -WIN;
      return (us.length - them.length) * 12 - 6;
    }

    // If all exits are joined around a head, leaving it cannot split
    // those exits. Each open diagonal joins two consecutive directions.
    function fork(p) {
      if (exits[p] < 2) return false;
      let groups = exits[p];
      const row = steps[p];
      for (let i = 0; i < 4; i++) {
        const x = row[i], y = row[(i + 1) & 3];
        if (x >= 0 && y >= 0 && free[x] && free[y] && free[x + y - p]) groups--;
      }
      return groups > 1;
    }

    // If B can mirror all of A's reachable half across a grid line,
    // crossing that line would require stepping onto B.
    function mirrored(a, b) {
      if (color[a] === color[b] || (xs[a] !== xs[b] && ys[a] !== ys[b])) return false;
      const vertical = xs[a] === xs[b], axis = vertical ? ys : xs;
      const sum = axis[a] + axis[b], side = Math.sign(axis[b] - axis[a]);
      let end = 1;
      queue[0] = a;
      seen[a] = ++stamp;
      for (let i = 0; i < end; i++) {
        for (const z of adj[queue[i]]) {
          if (!free[z] || seen[z] === stamp) continue;
          seen[z] = stamp;
          const delta = sum - 2 * axis[z];
          if (delta * side < 0) continue;
          const image = sum - axis[z];
          if (image < 0 || image >= (vertical ? h : w) || !free[z + delta * (vertical ? w : 1)]) return false;
          queue[end++] = z;
        }
      }
      return true;
    }

    // Look for a guaranteed cut without guessing the opponent's replies.
    // If A can reach v no later than B, *every* shortest A-v path is safe:
    // B's distance to its ith tile is at least i, and A wins ties. Thus B
    // can never use the prefix, even before the cut has been completed.
    const distance = new Uint8Array(n), enemy = new Uint8Array(n);
    const parent = new Uint8Array(n);
    function wave(start, dist, verticalFirst) {
      dist.fill(255);
      dist[start] = 0;
      queue[0] = start;
      let end = 1;
      for (let i = 0; i < end; i++) {
        const v = queue[i];
        for (let j = 0; j < 4; j++) {
          const z = steps[v][j ^ verticalFirst];
          if (z < 0 || !free[z] || dist[z] !== 255) continue;
          dist[z] = dist[v] + 1;
          parent[z] = v;
          queue[end++] = z;
        }
      }
      return end;
    }
    function seal(a, b, remaining) {
      wave(b, enemy, 0);
      // Try cuts approaching the boundary horizontally and vertically.
      for (let pass = 0; pass < 2; pass++) {
        const end = wave(a, distance, pass);
        for (let i = end - 1; i > 0; i--) {
          const v = queue[i], length = distance[v];
          if (length > enemy[v]) continue;
          tick();
          let first;
          for (let z = v; z !== a; z = parent[z]) {
            setFree(z, 0);
            first = z;
          }
          let win = false;
          if (fork(v) || adj[v].includes(b) || enemy[v] === 255) {
            const cap = upper(b);
            win = length > cap;
            // order marks all tiles B can still reach. Try to finish in
            // a private component, blocking just the exits back to B.
            if (!win && remaining - (clock - 1) > cap) {
              let blocked = 0;
              for (let j = 0; j < 4; j++) {
                const z = steps[v][j];
                if (z >= 0 && free[z] && order[z]) {
                  blocked |= 1 << j;
                  setFree(z, 0);
                }
              }
              if (exits[v]) {
                const bound = upper(v);
                win = length + bound > cap && length + longest(v, bound, 2).length > cap;
              }
              for (let j = 0; j < 4; j++) if (blocked & (1 << j)) setFree(steps[v][j], 1);
            }
          }
          for (let z = v; z !== a; z = parent[z]) setFree(z, 1);
          if (win) return first;
        }
      }
      return -1;
    }

    const candidates = new Uint8Array(n * 4), ranks = new Int16Array(n * 4);
    const killer = new Int16Array(n);
    function value(a, b, depth, alpha, beta, hash, ply, checkSplit) {
      tick();
      if (!exits[a]) return -WIN;
      if (!exits[b]) return WIN;
      if (ply && mirrored(a, b)) return -WIN;
      if (!depth || checkSplit) {
        const estimate = evaluate(free, a, b);
        if (!estimate.shared) return race(a, b, 4 + depth * 2, estimate);
        if (!depth) return estimate.score;
      }

      const pair = (a << 8) | b;
      const slot = (hash ^ Math.imul(pair, 0x9e3779b1)) & (slots - 1);
      const hit = matches(slot, pair);
      if (hit && (depths[slot] >= depth || Math.abs(scores[slot]) === WIN)) {
        const result = scores[slot], bound = bounds[slot];
        if (!bound || (bound > 0 ? result >= beta : result <= alpha)) {
          if (!ply) rootMove = moves[slot];
          return result;
        }
      }

      // Run the more expensive constructive proof once near the root.
      if (ply <= 4 && depth === 4) {
        const cut = seal(a, b, remain - ply);
        if (cut >= 0) {
          if (!ply) rootMove = cut;
          store(slot, pair, depth, cut, WIN, 0);
          return WIN;
        }
      }

      // Search the previous best reply first, then moves that cut off a
      // sibling variation or challenge the opponent for open ice.
      const start = ply * 4, preferred = hit ? moves[slot] : -1;
      let end = start;
      for (const v of adj[a]) {
        if (!free[v]) continue;
        const rank = v === preferred ? 1000 : v === killer[ply] ? 500 :
          exits[v] * 3 - Math.abs(xs[v] - xs[b]) - Math.abs(ys[v] - ys[b]);
        let i = end++;
        while (i > start && ranks[i - 1] < rank) {
          candidates[i] = candidates[i - 1];
          ranks[i] = ranks[i - 1];
          i--;
        }
        candidates[i] = v;
        ranks[i] = rank;
      }

      const initial = alpha, maySplit = fork(a);
      let best = -WIN - 1, move = -1;
      for (let i = start; i < end; i++) {
        const v = candidates[i];
        // If v was reachable from B, the same path still reaches the
        // new head unless B was directly adjacent to v.
        const test = maySplit || adj[v].includes(b);
        setFree(v, 0);
        // Principal variation search. A narrow window suffices to reject
        // a later move. Re-search any improvement inside the full window.
        const scout = i !== start && alpha + 1 < beta;
        const lower = scout ? -alpha - 1 : -beta;
        let score = -value(b, v, depth - 1, lower, -alpha, hash ^ keys[v], ply + 1, test);
        if (scout && score > alpha && score < beta) {
          score = -value(b, v, depth - 1, -beta, -alpha, hash ^ keys[v], ply + 1, test);
        }
        setFree(v, 1);
        if (score > best) { best = score; move = v; }
        if (score > alpha) alpha = score;
        if (alpha >= beta) {
          if (end > start + 1) killer[ply] = v;
          break;
        }
      }
      if (!ply) rootMove = move;
      if (!hit || depth >= depths[slot] || Math.abs(best) === WIN) {
        const bound = Math.abs(best) === WIN ? 0 : best <= initial ? -1 : best >= beta ? 1 : 0;
        store(slot, pair, depth, move, best, bound);
      }
      return best;
    }

    function search(state, limit, ms, report) {
      // Timeouts unwind through the disposable copy. Rebuild all mutable
      // board data on entry. Only completed nodes reach the table.
      deadline = performance.now() + ms;
      ticks = 0;
      free = state.free.slice();
      killer.fill(-1);
      mask.fill(0);
      let hash = 0;
      remain = 0;
      for (let i = 0; i < n; i++) {
        exits[i] = degree(free, i);
        if (free[i]) {
          mask[i >> 5] |= 1 << (i & 31);
          hash ^= keys[i];
          remain++;
        }
      }
      const {a, b} = state;
      if (!exits[a]) return true;
      if (!exits[b]) {
        report({move: adj[a].find(v => free[v]), score: WIN, depth: 1});
        return true;
      }
      try {
        if (!evaluate(free, a, b).shared) {
          const capA = upper(a), capB = upper(b);
          for (let budget = 8; budget <= (limit < 5 ? 8 : 1 << 21); budget *= 4) {
            const us = longest(a, capA, budget);
            const score = us.length > capB ? WIN : compare(us, longest(b, capB, budget));
            report({move: us.move, score, depth: budget});
            // Even in defeat, find the longest resistance we can.
            if (score === WIN || (score === -WIN && us.length === us.cap)) break;
          }
          return true;
        }
        for (let depth = 1; depth <= Math.min(remain, limit); depth++) {
          const score = value(a, b, depth, -WIN, WIN, hash, 0, false);
          report({move: rootMove, score, depth});
          if (Math.abs(score) === WIN) return true;
        }
        return true;
      } catch (error) {
        if (error !== timeout) throw error;
        return false;
      }
    }
    return {search};
  }

  // Embed the worker so the game still runs directly from a local folder.
  function think(createBoard, createSolver) {
    let engine, epoch = 0;
    self.onmessage = ({data}) => {
      const run = ++epoch;
      if (data.stop) return;
      const {id, w, h, tasks, limit, pondering, endBy} = data;
      // A lower level must not inherit the evaluation bar's deeper search.
      if (!engine || engine.w !== w || engine.h !== h || engine.limit !== limit) {
        engine = {...createSolver(createBoard(w, h)), w, h, limit};
      }
      // Yield frequently while guessing human moves. A real turn can
      // then take priority, reusing the completed subtrees for its reply.
      let index = 0, round = 0;
      function next() {
        if (epoch !== run || !tasks.length) return;
        const state = tasks[index];
        const remaining = endBy - performance.timeOrigin - performance.now();
        const ms = pondering ? 20 : Number.isFinite(remaining) ? Math.min(135, remaining) : 135;
        const done = ms <= 0 || engine.search(state, limit, ms, result => {
          const proven = Math.abs(result.score) === 30000;
          if (result.depth > (state.depth || 0) || (proven && !state.proven)) {
            state.depth = result.depth;
            state.proven = proven;
            self.postMessage({id, target: state.target, ...result});
          }
        });
        if (!pondering) {
          self.postMessage({id, done: true});
          return;
        }
        if (done) tasks.splice(index, 1);
        else index++;
        if (index >= tasks.length) { index = 0; round++; }
        if (tasks.length && round < 20) setTimeout(next, 0);
      }
      next();
    };
  }

  function newWorker() {
    const script = '(' + think.toString() + ')(' + createBoard.toString() + ',' + createSolver.toString() + ');';
    const url = URL.createObjectURL(new Blob([script], {type: 'text/javascript'}));
    try { return new Worker(url); }
    finally { URL.revokeObjectURL(url); }
  }

  window.IceDuelEngine = {createBoard, createSolver, newWorker};
})();
