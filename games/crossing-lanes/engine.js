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

  function lanePriority(mine, other, last, lane) {
    const distance = mine[lane];
    const blocks = other[distance + 1] === lane - 1;
    const releases = distance > 0 && other[distance] === lane - 1;
    const finish = distance + 1 === last;
    const safe = !finish && other[distance + 2] !== lane;
    return 13 * Number(blocks) - 9 * Number(releases) + 3 * Number(safe)
      + Number(lane === last) + 4 * Number(finish && blocks);
  }

  function orderedMoves(mine, other, last, preferred) {
    const moves = [];
    for (let lane = 1; lane <= last; lane += 1) {
      if (!available(mine, other, last, lane)) continue;
      const priority = lane === preferred ? 100 : lanePriority(mine, other, last, lane);
      // Insertion sort avoids allocating a comparator closure at every node.
      let index = moves.length;
      while (index > 0 && moves[index - 1].priority < priority) {
        moves[index] = moves[index - 1];
        index -= 1;
      }
      moves[index] = { lane, priority };
    }
    return moves;
  }

  function potential(mine, other, last) {
    let score = 0;
    for (let lane = 1; lane <= last; lane += 1) {
      const distance = mine[lane];
      if (distance === last) continue;
      const first = distance + 1;
      const canMove = other[first] !== lane;
      score += canMove ? 22 : -7;

      // A blocker on its finish edge will never vacate the crossing.
      let runway = 0;
      let clear = true;
      for (let crossing = first; crossing <= last; crossing += 1) {
        if (other[crossing] === lane) {
          clear = false;
          if (lane === last) {
            score -= 16 * (last - crossing + 1);
            break;
          }
          score -= 3;
        }
        if (clear) runway += 1;
      }
      score += 3 * runway;

      // Moving past an opponent's crossing removes a future obstruction.
      if (distance > 0 && other[distance] > lane) score += 2;
    }
    return score;
  }

  function evaluation(mine, other, last) {
    return potential(mine, other, last) - potential(other, mine, last);
  }

  function pick(position, options = {}) {
    const size = position.n;
    const last = size - 1;
    const mine = (position.turn === 0 ? position.blue : position.red).slice();
    const other = (position.turn === 0 ? position.red : position.blue).slice();
    const preferred = orderedMoves(mine, other, last, 0);
    if (!preferred.length) {
      return { lane: null, score: -MATE, exact: true, plies: 0, depth: 0, nodes: 0 };
    }

    const started = performance.now();
    const budget = Math.max(4, options.budget ?? 450);
    const deadline = started + budget;
    let checkDeadline = deadline;
    let nodes = 0;
    function visit() {
      nodes += 1;
      if ((nodes & 255) === 0 && performance.now() >= checkDeadline) throw TIME_UP;
    }

    // With at most eight lanes, the pair of base-n codes fits in a safe integer.
    // The first code always describes the mover, so a transpose needs no extra bit.
    const place = Array.from({ length: size }, (_, i) => i ? size ** (i - 1) : 0);
    const span = size ** last;
    const code = vector => vector.reduce((total, distance, i) => total + distance * place[i], 0);
    const rootMine = code(mine);
    const rootOther = code(other);
    const remaining = 2 * last * last - [...mine, ...other].reduce((sum, distance) => sum + distance, 0);

    function result(lane, score, depth) {
      const exact = Math.abs(score) >= MATE_THRESHOLD;
      return { lane, score, exact, plies: exact ? MATE - Math.abs(score) : null, depth, nodes };
    }

    if (options.solve && size <= EXACT_SIZE) {
      const limit = last * last;
      const totals = new Uint8Array(span);
      const ranks = new Uint16Array(span);
      const counts = new Uint16Array(limit + 1);
      for (let vector = 0; vector < span; vector += 1) {
        const total = vector % size + totals[Math.floor(vector / size)];
        totals[vector] = total;
        ranks[vector] = counts[total]++;
      }
      // With a custom position, the difference in totals need not start at
      // zero. If the mover is d steps behind, the next mover is 1-d behind.
      // Only these two layer differences are reachable during this search.
      const difference = totals[rootOther] - totals[rootMine];
      const offsets = new Map();
      let entries = 0;
      for (const delta of [difference, 1 - difference]) {
        const layer = new Uint32Array(limit + 1);
        offsets.set(delta, layer);
        for (let total = 0; total <= limit; total += 1) {
          const otherTotal = total + delta;
          if (otherTotal < 0 || otherTotal > limit) continue;
          layer[total] = entries;
          entries += counts[total] * counts[otherTotal];
        }
      }
      const cache = new Int8Array(entries);
      const exactMate = 127;
      // Reserve time for a shallow search if a slow device exhausts the exact budget.
      checkDeadline = started + 0.82 * budget;

      function exact(first, second, fc, sc) {
        visit();
        const ft = totals[fc];
        const st = totals[sc];
        const offset = offsets.get(st - ft)[ft];
        const key = offset + ranks[fc] * counts[st] + ranks[sc];
        const cached = cache[key];
        if (cached) return cached;
        let best = -exactMate;
        for (let lane = 1; lane <= last; lane += 1) {
          if (!available(first, second, last, lane)) continue;
          first[lane] += 1;
          const child = exact(second, first, sc, fc + place[lane]);
          first[lane] -= 1;
          const score = child < 0 ? -child - 1 : -child + 1;
          if (score > best) best = score;
          if (score === exactMate - 1) break;
        }
        cache[key] = best;
        return best;
      }

      try {
        const best = exact(mine, other, rootMine, rootOther);
        for (const { lane } of preferred) {
          mine[lane] += 1;
          const child = exact(other, mine, rootOther, rootMine + place[lane]);
          mine[lane] -= 1;
          if ((child < 0 ? -child - 1 : -child + 1) === best) {
            const score = Math.sign(best) * (MATE - exactMate + Math.abs(best));
            return result(lane, score, remaining);
          }
        }
      } catch (error) {
        if (error !== TIME_UP) throw error;
        mine.splice(0, size, ...(position.turn === 0 ? position.blue : position.red));
        other.splice(0, size, ...(position.turn === 0 ? position.red : position.blue));
      }
      checkDeadline = deadline;
    }

    const table = new Map();
    function negamax(first, second, fc, sc, depth, ply, alpha, beta) {
      visit();
      const key = fc * span + sc;
      const cached = table.get(key);
      if (cached && cached.depth >= depth) {
        if (cached.bound === 0 || (cached.bound === 1 && cached.score >= beta) ||
            (cached.bound === -1 && cached.score <= alpha)) return cached.score;
      }

      if (depth === 0) {
        for (let lane = 1; lane <= last; lane += 1) {
          if (available(first, second, last, lane)) return evaluation(first, second, last);
        }
        return -MATE + ply;
      }

      const moves = orderedMoves(first, second, last, cached?.lane);
      if (!moves.length) return -MATE + ply;
      const originalAlpha = alpha;
      let best = -Infinity;
      let bestLane = moves[0].lane;
      for (const { lane } of moves) {
        first[lane] += 1;
        const score = -negamax(second, first, sc, fc + place[lane], depth - 1, ply + 1, -beta, -alpha);
        first[lane] -= 1;
        if (score > best) {
          best = score;
          bestLane = lane;
        }
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      if ((cached && cached.depth <= depth) || (!cached && table.size < 150000)) {
        const bound = best <= originalAlpha ? -1 : best >= beta ? 1 : 0;
        table.set(key, { depth, score: best, bound, lane: bestLane });
      }
      return best;
    }

    let best = result(preferred[0].lane, evaluation(mine, other, last), 0);
    const maxDepth = Math.min(remaining, options.depth ?? remaining);
    for (let depth = 1; depth <= maxDepth; depth += 1) {
      if (depth > 1 && performance.now() >= deadline) break;
      const moves = orderedMoves(mine, other, last, best.lane);
      let bestScore = -Infinity;
      let bestLane = moves[0].lane;
      const candidates = [];
      try {
        for (const { lane } of moves) {
          mine[lane] += 1;
          const lowerBound = options.variety ? -Infinity : bestScore;
          const score = -negamax(other, mine, rootOther, rootMine + place[lane],
            depth - 1, 1, -Infinity, -lowerBound);
          mine[lane] -= 1;
          if (score > bestScore) {
            bestLane = lane;
            bestScore = score;
          }
          if (options.variety) candidates.push({ lane, score });
        }
      } catch (error) {
        if (error !== TIME_UP) throw error;
        break;
      }

      // Casual moves vary among non-forced options. A found win is always taken.
      if (options.variety && Math.abs(bestScore) < MATE_THRESHOLD) {
        const close = candidates.filter(candidate => candidate.score >= bestScore - options.variety);
        const choice = close[Math.floor(Math.random() * close.length)];
        bestLane = choice.lane;
        bestScore = choice.score;
      }
      best = result(bestLane, bestScore, depth);
      if (best.exact) break;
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
