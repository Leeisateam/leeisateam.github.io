/* Crossing Lanes rules and search. The same source runs on the page and in a worker. */
(function installCrossingLanes(root) {
  "use strict";

  const MATE = 10000;
  const MATE_THRESHOLD = 9800;
  const MAX_SIZE = 9;
  const EXACT_SIZE = 6;
  const TIME_UP = Symbol("search deadline");

  function initial(n) {
    return { n, blue: Array(n).fill(0), red: Array(n).fill(0), turn: 0 };
  }

  function available(mine, other, last, lane) {
    const distance = mine[lane];
    return distance < last && other[distance + 1] !== lane;
  }

  function legalMoves(position, side = position.turn) {
    const mine = side === 0 ? position.blue : position.red;
    const other = side === 0 ? position.red : position.blue;
    const last = position.n - 1;
    const moves = [];
    for (let lane = 1; lane <= last; lane += 1) {
      if (available(mine, other, last, lane)) moves.push(lane);
    }
    return moves;
  }

  function moveDetails(position, lane) {
    const side = position.turn;
    const distance = (side === 0 ? position.blue : position.red)[lane];
    return {
      side,
      lane,
      from: side === 0 ? [lane, distance] : [distance, lane],
      to: side === 0 ? [lane, distance + 1] : [distance + 1, lane]
    };
  }

  function advance(position, lane) {
    const { n, blue, red, turn } = position;
    const mine = turn === 0 ? blue : red;
    const other = turn === 0 ? red : blue;
    if (!Number.isInteger(lane) || lane < 1 || lane >= n || !available(mine, other, n - 1, lane)) {
      return null;
    }
    const advanced = mine.slice();
    advanced[lane] += 1;
    return turn === 0
      ? { n, blue: advanced, red, turn: 1 }
      : { n, blue, red: advanced, turn: 0 };
  }

  function validPosition(position) {
    const n = position?.n;
    if (!Number.isInteger(n) || n < 2 || n > MAX_SIZE ||
        (position.turn !== 0 && position.turn !== 1)) return false;
    for (const vector of [position.blue, position.red]) {
      if (!Array.isArray(vector) || vector.length !== n || vector[0] !== 0) return false;
      for (const distance of vector) {
        if (!Number.isInteger(distance) || distance < 0 || distance >= n) return false;
      }
    }
    for (let x = 1; x < n; x += 1) {
      const y = position.blue[x];
      if (y > 0 && position.red[y] === x) return false;
    }
    return true;
  }

  function loadHistory(n, lanes, start) {
    if (!Number.isInteger(n) || n < 2 || n > MAX_SIZE ||
        !Array.isArray(lanes) || lanes.length > 2 * (n - 1) ** 2) return null;
    if (start === undefined) start = initial(n);
    if (!validPosition(start) || start.n !== n) return null;
    const positions = [{ n, turn: start.turn, blue: start.blue.slice(), red: start.red.slice() }];
    const moves = [];
    for (const lane of lanes) {
      const current = positions.at(-1);
      const child = advance(current, lane);
      if (child === null) return null;
      moves.push(moveDetails(current, lane));
      positions.push(child);
    }
    return { positions, moves };
  }

  // A lane's local score depends on its index, progress and two crossings.
  // The current square can hold an immediate or distant opponent. The next
  // one is past the opponent, occupied, a race (both one away), or open.
  // The rounded coefficients come from self-play seeded by solved games.
  // Build the tiny single-lane tables on demand. They contain no game moves.
  const PAST = 0, BLOCKED = 1, RACE = 2, OPEN = 3;
  const HOLD = 4, DISTANT = 8;

  const laneValues = [];

  function makeValues(last) {
    const values = new Int16Array(9 * 256);
    for (let lane = 1; lane <= last; lane++) {
      for (let d = 0; d <= last; d++) {
        const offset = (lane << 8) + (d << 4);
        const left = last - d;
        const edge = last - lane;
        // Staying here could deny the opponent (last - lane + 1)
        // steps, at a cost of our own (last - d) steps.
        const balance = d + 1 - lane;
        const gain = Math.max(balance, 0);
        const cost = Math.max(-balance, 0);
        const even = Number(balance === 0);
        // Reserve moves and progress relative to the diagonal.
        let base = 54 * left - 43 * gain + 10 * cost - 19 * even + left * edge;
        if (!d) base += 19 - 8 * edge;
        if (d === lane) base -= 18;
        if (d > lane) base -= 8;
        if (left === 1) base += 12;

        // Value holding and releasing a crossing jointly with the next one.
        const hold = 24 + 22 * gain + 21 * cost + 10 * even - 12 * left;
        const distant = 4 + 9 * cost - 6 * even - 4 * left;
        if (!left) {
          values[offset] = base - 10;
          values[offset + HOLD] = base - 10 + hold + 7 + 21 * gain;
          values[offset + DISTANT] = base - 10 + distant + 25 + 23 * gain;
          continue;
        }
        const blocked = base - 21 + 8 * gain + cost - 12 * even - 5 * left;
        const race = base - 2 + 3 * balance;
        const open = base + 25 + 35 * gain + 16 * cost + 23 * even - 7 * left;
        values[offset + PAST] = base;
        values[offset + BLOCKED] = blocked;
        values[offset + RACE] = race;
        values[offset + OPEN] = open;
        values[offset + HOLD + PAST] = base + hold;
        values[offset + HOLD + BLOCKED] = blocked + hold + 61 - 4 * gain + 18 * cost;
        values[offset + HOLD + RACE] = race + hold + 12 - 13 * gain - 2 * cost;
        values[offset + HOLD + OPEN] = open + hold + 6 - 27 * gain - 6 * cost;
        values[offset + DISTANT + PAST] = base + distant;
        values[offset + DISTANT + BLOCKED] = blocked + distant + 51 - 3 * gain + 15 * cost;
        values[offset + DISTANT + RACE] = race + distant;
        values[offset + DISTANT + OPEN] = open + distant;
      }
    }
    return values;
  }

  function potential(a, b, last, values, tempo) {
    let score = 0;
    for (let i = 1; i <= last; i++) {
      const d = a[i], behind = b[d], ahead = b[d + 1];
      const hold = behind > i ? 0 : behind === i - 1 ? HOLD : DISTANT;
      const next = ahead > i ? PAST : ahead === i ? BLOCKED : ahead === i - 1 ? RACE : OPEN;
      score += values[(i << 8) + (d << 4) + hold + next];
      if (next === RACE) score += tempo;
      // Only an obstruction in the outermost lane is necessarily
      // permanent just from the blocker's own progress.
      let end = d;
      while (end < last && b[end + 1] !== i) end++;
      score += 5 * (end - d);
      if (i === last) score -= 12 * (last - end);
    }
    return score;
  }

  // Reuse the buffers in a worker, never a previous search's scores. A
  // zero entry is empty irrespective of the key. At most 12 MiB per worker.
  let workspace;
  function scratch(bits) {
    const count = 1 << bits;
    if (!workspace || workspace.entries.length < count) {
      workspace = { keys: new Float64Array(count), entries: new Int32Array(count) };
    } else {
      workspace.entries.fill(0, 0, count);
    }
    return workspace;
  }

  function legalMask(a, b, last) {
    let mask = 0;
    for (let i = 1; i <= last; i++) {
      if (available(a, b, last, i)) mask |= 1 << i;
    }
    return mask;
  }

  function pick(position, options = {}) {
    const started = performance.now();
    const size = position.n;
    const last = size - 1;
    const budget = Math.max(4, options.budget ?? 450);
    const deadline = started + budget;
    const remaining = 2 * last * last - [...position.blue, ...position.red].reduce((a, b) => a + b, 0);
    const maxDepth = Math.min(remaining, options.depth ?? remaining);
    const solve = options.solve && size <= EXACT_SIZE;

    // Search mutates private copies only. Treat the crossings outside
    // the board as already passed, including the empty starting corner.
    const mine = new Uint8Array(size + 1);
    const other = new Uint8Array(size + 1);
    function reset() {
      mine.set(position.turn ? position.red : position.blue);
      other.set(position.turn ? position.blue : position.red);
      mine[0] = mine[size] = other[0] = other[size] = size;
    }
    reset();
    const place = new Uint32Array(size);
    // With the mover first, swapping colors and transposing the board
    // leaves the key unchanged. Even 9^16 fits in a JS safe integer.
    let span = 1, rootMine = 0, rootOther = 0;
    for (let i = 1; i <= last; i++) {
      place[i] = span;
      rootMine += span * mine[i];
      rootOther += span * other[i];
      span *= size;
    }
    const ourMoves = legalMask(mine, other, last);
    const theirMoves = legalMask(other, mine, last);
    if (!ourMoves) return { lane: null, bestLanes: [], score: -MATE, exact: true, plies: 0, depth: 0, nodes: 0 };

    const bits = size <= 4 || maxDepth <= 3 || remaining <= 11 ? 10 :
      (size === 5 || (!solve && maxDepth <= 10)) ? 15 :
      (solve || maxDepth <= 14) ? 19 : 20;
    const { keys, entries } = scratch(bits);
    const order = new Int16Array(9 * (remaining + 1));
    const killer = new Uint8Array(remaining + 1);
    const secondKiller = new Uint8Array(remaining + 1);
    let nodes = 0;
    let values;
    let stop = deadline;
    let rootLane = 0;
    let preferred = 0;
    const candidates = new Int16Array(size);

    const LOWER = 1, UPPER = 2;
    function search(a, b, ac, bc, moves, replies, depth, ply, alpha, beta) {
      if ((++nodes & 255) === 0 && performance.now() >= stop) throw TIME_UP;
      if (!moves) return -MATE + ply;
      if (!depth) {
        // The mover can win a race now, but must also spend a move.
        const estimate = potential(a, b, last, values, 9) - potential(b, a, last, values, -9) - 48;
        return Math.max(1 - MATE_THRESHOLD, Math.min(MATE_THRESHOLD - 1, estimate));
      }

      // The hash picks a slot. Only a matching full key and depth can
      // justify a cutoff. Other depths can still suggest a move. Each
      // step adds one to total progress, so the key also determines ply.
      // Entry from low to high: lane (4), depth (8), bound (2), pad (2), score (16).
      const key = ac * span + bc;
      const index = (Math.imul(ac, 0x9e3779b1) ^ Math.imul(bc, 0x85ebca77)) >>> (32 - bits);
      const entry = keys[index] === key ? entries[index] : 0;
      const cached = entry & 15;
      if (ply && ((entry >>> 4) & 255) === depth) {
        const score = entry >> 16;
        const bound = (entry >>> 12) & 3;
        if (!bound || (bound === LOWER ? score >= beta : score <= alpha)) return score;
      }

      // Order in a separate slice per ply. Reuse the last two moves that
      // cut off siblings, matching both the lane and its starting distance.
      const start = ply * 9;
      let end = start;
      const hint = ply ? cached : preferred;
      for (let mask = moves; mask; mask &= mask - 1) {
        const i = 31 - Math.clz32(mask & -mask);
        const d = a[i];
        const next = b[d + 1];
        let rank = 0;
        const code = 16 * i + d;
        if (i === hint) rank = 500;
        else if (killer[ply] === code) rank = 350;
        else if (secondKiller[ply] === code) rank = 200;
        else {
          if (next < i) rank += next === i - 1 ? 40 + 4 * (d + 2 - i) : 12;
          if (b[d] === i - 1) rank -= 25 + 4 * (d + 1 - i);
          if (d + 1 === last) rank -= 8;
          else if (b[d + 2] === i) rank -= 6;
        }
        const item = rank * 16 + (15 - i);
        let j = end++;
        while (j > start && item > order[j - 1]) {
          order[j] = order[j - 1];
          j--;
        }
        order[j] = item;
      }

      const original = alpha;
      let best = -MATE, lane = 0;
      const variety = !ply && options.variety;
      const collect = !ply && options.allBest;
      for (let j = start; j < end; j++) {
        const i = 15 - (order[j] & 15);
        const d = a[i];
        // Only two enemy lanes can change legality: the one we free
        // and the one we enter. Our own other lanes cannot change.
        let nextMoves = replies;
        if (b[d] === i - 1) nextMoves |= 1 << d;
        if (b[d + 1] === i - 1) nextMoves &= ~(1 << (d + 1));
        const nextReplies = d + 1 < last && b[d + 2] !== i ? moves : moves ^ (1 << i);
        a[i]++;

        // Normally a score of alpha can be just an upper bound. For hints,
        // put equality inside the root window so a tie is proved. A move
        // that could take the lead still gets the usual wider re-search.
        const scout = j !== start && depth >= 3 && alpha + 1 < beta && !variety;
        const floor = collect && j !== start ? alpha - 1 : alpha;
        let score = -search(b, a, bc, ac + place[i], nextMoves, nextReplies,
          depth - 1, ply + 1, scout ? -alpha - 1 : -beta, variety ? MATE : -floor);
        if (scout && score > alpha && score < beta) {
          score = -search(b, a, bc, ac + place[i], nextMoves, nextReplies,
            depth - 1, ply + 1, -beta, -alpha);
        }
        a[i]--;
        if (variety || collect) candidates[i] = score;
        if (score > best) {
          best = score;
          lane = i;
          if (best >= beta || (!collect && best === MATE - ply - 1)) {
            const code = 16 * i + d;
            if (killer[ply] !== code) {
              secondKiller[ply] = killer[ply];
              killer[ply] = code;
            }
            break;
          }
          if (best > alpha) alpha = best;
        }
      }
      const bound = best <= original ? UPPER : best >= beta ? LOWER : 0;
      keys[index] = key;
      entries[index] = (best << 16) | (bound << 12) | (depth << 4) | lane;
      if (!ply) rootLane = lane;
      return best;
    }

    function result(lane, score, depth) {
      const exact = Math.abs(score) >= MATE_THRESHOLD;
      return { lane, score, exact, plies: exact ? MATE - Math.abs(score) : null, depth, nodes };
    }

    function iteration(depth) {
      const score = search(mine, other, rootMine, rootOther, ourMoves, theirMoves, depth, 0, -MATE, MATE);
      preferred = rootLane;
      if (options.variety && Math.abs(score) < MATE_THRESHOLD) {
        const close = [];
        for (let i = 1; i <= last; i++) {
          if ((ourMoves & (1 << i)) && candidates[i] > -MATE_THRESHOLD &&
              candidates[i] >= score - options.variety) close.push(i);
        }
        const lane = close[Math.floor(Math.random() * close.length)];
        return result(lane, candidates[lane], depth);
      }
      const answer = result(rootLane, score, depth);
      if (options.allBest && answer.exact) {
        answer.bestLanes = legalMoves(position).filter(i => candidates[i] === score);
      }
      return answer;
    }

    // Among equally long forced losses, prefer the defence that offers the
    // smallest fraction of winning replies. Only use complete continuations.
    function hardestDefence(best) {
      let fraction = 1;
      for (let i = 1; i <= last; i++) {
        if (!(ourMoves & (1 << i))) continue;
        mine[i]++;
        let total = 0, wins = 0;
        for (let j = 1; j <= last; j++) {
          if (!available(other, mine, last, j)) continue;
          other[j]++;
          // From the original player's perspective, only two boundaries
          // matter: a shorter loss than best, or a win after this reply.
          const score = search(mine, other, rootMine + place[i], rootOther + place[j],
            legalMask(mine, other, last), legalMask(other, mine, last), remaining - 2, 2, best.score - 1, 0);
          other[j]--;
          // A faster win for the opponent disqualifies this lane.
          if (score < best.score) {
            total = 0;
            break;
          }
          total++;
          if (score < 0) wins++;
        }
        mine[i]--;
        if (total && wins / total < fraction) {
          fraction = wins / total;
          best.lane = i;
        }
      }
    }

    if (solve) {
      // The sum of the steps left is an absolute upper bound on game
      // length. Reserve time for iterative deepening on slower devices.
      stop = started + 0.82 * budget;
      let solved;
      try {
        solved = iteration(remaining);
        if (!options.allBest && solved.score < 0 && (ourMoves & (ourMoves - 1))) hardestDefence(solved);
      } catch (error) {
        if (error !== TIME_UP) throw error;
        reset();
      }
      // Expiring during the optional tie-break cannot invalidate a proof.
      if (solved) return { ...solved, nodes };
      stop = deadline;
    }

    values = laneValues[last] ??= makeValues(last);
    const fallback = 31 - Math.clz32(ourMoves & -ourMoves);
    if (maxDepth <= 0) {
      const score = search(mine, other, rootMine, rootOther, ourMoves, theirMoves, 0, 0, -MATE, MATE);
      return result(fallback, score, 0);
    }
    let best = result(fallback, 0, 0);
    // Commit a move only after completing a whole iteration.
    try {
      for (let depth = 1; depth <= maxDepth; depth++) {
        best = iteration(depth);
        if (best.exact || performance.now() >= deadline) break;
      }
    } catch (error) {
      if (error !== TIME_UP) throw error;
    }
    best.nodes = nodes;
    return best;
  }

  root.CrossingEngine = {
    initial, legalMoves, moveDetails, advance, validPosition, loadHistory, pick,
    MAX_SIZE, EXACT_SIZE,
    workerSource: () => `(${installCrossingLanes.toString()})(globalThis);`
  };

  if (typeof document === "undefined" && typeof root.postMessage === "function") {
    root.addEventListener("message", ({ data }) => {
      try {
        root.postMessage({ result: pick(data.position, data.options) });
      } catch (error) {
        root.postMessage({ error: error.message || "Search failed" });
      }
    });
  }
})(globalThis);
