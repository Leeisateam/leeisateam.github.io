/* Tic-tac-toe rules, bot search and board evaluation. */
"use strict";

const X = 1;
const O = -1;
const EMPTY = 0;
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const WIN_SCORE = 1e12;
const SEARCH = [
  null, null, null, null,
  { depth: 1, nodes: 140, width: 6 },
  { depth: 2, nodes: 320, width: 7 },
  { depth: 3, nodes: 700, width: 8 },
  { depth: 4, nodes: 1400, width: 9 },
  { depth: 5, nodes: 2700, width: 10 },
  { depth: 6, nodes: 4900, width: 12 },
  { depth: 8, nodes: 9000, width: 14 }
];

function makeRules(width, height, target) {
  const size = width * height;
  const lines = [];
  const byCell = Array.from({ length: size }, () => []);
  const center = new Float64Array(size);

  for (let index = 0; index < size; index++) {
    const row = Math.floor(index / width);
    const column = index % width;
    center[index] = 1 / (1 + Math.abs(row - (height - 1) / 2) + Math.abs(column - (width - 1) / 2));

    for (const [dr, dc] of DIRECTIONS) {
      const endRow = row + (target - 1) * dr;
      const endColumn = column + (target - 1) * dc;
      if (endRow < 0 || endRow >= height || endColumn < 0 || endColumn >= width) continue;

      const line = [];
      for (let step = 0; step < target; step++) {
        const cell = (row + step * dr) * width + column + step * dc;
        line.push(cell);
        byCell[cell].push(lines.length);
      }
      lines.push(line);
    }
  }
  return { width, height, target, size, lines, byCell, center };
}

function winningCells(board, rules, index, side) {
  const result = new Set();
  for (const lineId of rules.byCell[index]) {
    const line = rules.lines[lineId];
    if (line.every(cell => board[cell] === side)) {
      for (const cell of line) result.add(cell);
    }
  }
  return result;
}

function makeSearchPosition(board, rules) {
  const xCounts = new Uint8Array(rules.lines.length);
  const oCounts = new Uint8Array(rules.lines.length);
  const weights = Array.from({ length: rules.target + 1 }, (_, count) => count ? 5 ** (count - 1) : 0);
  let score = 0;
  let empty = 0;

  function lineScore(id) {
    if (oCounts[id] === 0) return weights[xCounts[id]];
    if (xCounts[id] === 0) return -weights[oCounts[id]];
    return 0;
  }

  for (const mark of board) if (mark === EMPTY) empty++;
  for (let id = 0; id < rules.lines.length; id++) {
    for (const cell of rules.lines[id]) {
      if (board[cell] === X) xCounts[id]++;
      if (board[cell] === O) oCounts[id]++;
    }
    score += lineScore(id);
  }

  function update(cell, side, delta) {
    const counts = side === X ? xCounts : oCounts;
    for (const id of rules.byCell[cell]) {
      score -= lineScore(id);
      counts[id] += delta;
      score += lineScore(id);
    }
    board[cell] = delta === 1 ? side : EMPTY;
    empty -= delta;
  }

  function rankMoves(side) {
    const own = side === X ? xCounts : oCounts;
    const rival = side === X ? oCounts : xCounts;
    const moves = [];
    for (let cell = 0; cell < board.length; cell++) {
      if (board[cell] !== EMPTY) continue;
      let priority = rules.center[cell] * .7;
      let win = false;
      let block = false;
      for (const id of rules.byCell[cell]) {
        if (rival[id] === 0) {
          priority += weights[own[id] + 1] - weights[own[id]];
          if (own[id] + 1 === rules.target) win = true;
        }
        if (own[id] === 0 && rival[id] > 0) {
          priority += 1.1 * weights[rival[id]];
          if (rival[id] + 1 === rules.target) block = true;
        }
      }
      moves.push({ cell, priority, win, block });
    }
    moves.sort((a, b) => Number(b.win) - Number(a.win) || Number(b.block) - Number(a.block) || b.priority - a.priority);
    return moves;
  }

  return {
    get empty() { return empty; },
    get score() { return score; },
    update,
    rankMoves
  };
}

function chooseMove(currentBoard, rules, side, level) {
  const position = makeSearchPosition(currentBoard.slice(), rules);
  const moves = position.rankMoves(side);
  if (!moves.length) return -1;
  if (level >= 2 && moves[0].win) return moves[0].cell;
  if (level >= 3 && moves[0].block) return moves[0].cell;
  if (level <= 3) return moves[Math.floor(Math.random() * moves.length)].cell;
  return searchBest(position, rules, side, level, moves, 42).move;
}

// Shared alpha-beta search for bot moves and position evaluation.
// Only a completed search iteration contributes its score.
function searchBest(position, rules, side, level, moves, timeBudget) {
  const exact = rules.size === 9 && level === 10;
  const profile = SEARCH[level];
  const maxDepth = exact ? position.empty : Math.min(profile.depth, position.empty);
  const width = exact ? Infinity : profile.width;
  const deadline = performance.now() + timeBudget;
  let nodes = 0;
  let stopped = false;

  function negamax(turn, depth, alpha, beta, ply) {
    if (!exact && (++nodes > profile.nodes || ((nodes & 31) === 0 && performance.now() >= deadline))) {
      stopped = true;
      return 0;
    }
    if (position.empty === 0) return 0;

    const candidates = position.rankMoves(turn);
    if (candidates[0].win) return WIN_SCORE - ply - 1;
    const forcedBlock = candidates[0].block;
    if (forcedBlock && candidates[1]?.block) return -WIN_SCORE + ply + 2;
    if (depth === 0) return position.score * turn;

    let best = -Infinity;
    const count = forcedBlock ? 1 : Math.min(width, candidates.length);
    for (let i = 0; i < count; i++) {
      const { cell } = candidates[i];
      position.update(cell, turn, 1);
      const value = -negamax(-turn, depth - 1, -beta, -alpha, ply + 1);
      position.update(cell, turn, -1);
      if (stopped) return 0;
      best = Math.max(best, value);
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    return best;
  }

  let bestCell = moves[0].cell;
  let preferred = moves[0];
  let evaluatedScore = position.score * side;
  let completedDepth = 0;
  const firstDepth = exact ? maxDepth : 1;
  for (let depth = firstDepth; depth <= maxDepth; depth++) {
    const candidates = moves.slice(0, width);
    candidates.splice(candidates.indexOf(preferred), 1);
    candidates.unshift(preferred);
    let bestScore = -Infinity;
    let bestMove = preferred;
    for (const move of candidates) {
      position.update(move.cell, side, 1);
      const score = -negamax(-side, depth - 1, -Infinity, -bestScore, 1);
      position.update(move.cell, side, -1);
      if (stopped) break;
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }
    if (stopped) break;
    preferred = bestMove;
    bestCell = bestMove.cell;
    evaluatedScore = bestScore;
    completedDepth = depth;
    if (bestScore > WIN_SCORE / 2) break;
  }
  return { move: bestCell, score: evaluatedScore, depth: completedDepth };
}

function evaluateBoard(currentBoard, rules, side, winner, remaining) {
  if (winner !== EMPTY || remaining === 0) {
    return {
      xShare: winner === X ? 100 : winner === O ? 0 : 50,
      verdict: winner === EMPTY ? "Draw" : (winner === X ? "X wins" : "O wins"),
      detail: "Final result"
    };
  }

  const position = makeSearchPosition(currentBoard.slice(), rules);
  const moves = position.rankMoves(side);
  let score;
  let depth = 0;
  let proven = rules.size === 9;

  // A win this turn or two distinct opposing winning squares is decisive,
  // even when the full board is too large for exhaustive search.
  if (moves[0].win) {
    score = WIN_SCORE * side;
    proven = true;
  } else if (moves[0].block && moves[1]?.block) {
    score = -WIN_SCORE * side;
    proven = true;
  } else {
    const candidates = moves[0].block ? moves.slice(0, 1) : moves;
    const result = searchBest(position, rules, side, 10, candidates, 20);
    score = result.score * side;
    depth = result.depth;
  }

  if (proven) {
    const verdict = score === 0 ? "Draw with perfect play" :
      (score > 0 ? "X" : "O") + " can force a win";
    return {
      xShare: score === 0 ? 50 : score > 0 ? 100 : 0,
      verdict,
      detail: rules.size === 9 ? "Exact minimax evaluation" : "Decisive tactical position"
    };
  }

  // Compress the line-score heuristic into a readable bar. The relative
  // lengths signify evaluation strength, never a calibrated win probability.
  const scale = 2 * 5 ** (rules.target - 2) + Math.sqrt(rules.lines.length);
  const advantage = Math.tanh(score / scale);
  return {
    xShare: 50 + 45 * advantage,
    verdict: Math.abs(advantage) < 0.08 ? "Roughly even" : (advantage > 0 ? "X" : "O") + " advantage",
    detail: depth > 0 ? "Estimated · " + depth + "-ply search" : "Estimated · line strength"
  };
}
