(() => {
  'use strict';
  // Outcomes only, relative to the opener. The odd rectangles through
  // 9 × 15 and 11 × 13 were solved previously. No move data is needed
  // to choose the turn order or to label the starting position.
  function opening(w, h) {
    if (w * h % 2 === 0) return 1;
    const short = Math.min(w, h), long = Math.max(w, h);
    return short <= 9 || (short === 11 && long <= 13) ? 0 : null;
  }

  function firstPlayer(s) {
    if (s.first !== 'auto') return Number(s.first);
    if (s.mode !== 'solo') return 0;
    return s.human ^ (opening(s.w, s.h) ?? 0);
  }

  function create(s) {
    const {w, h} = s;
    const board = window.IceDuelEngine.createBoard(w, h);
    const {n, steps, choices} = board;
    const first = firstPlayer(s);
    const p = [0, n - 1];
    const free = new Uint8Array(n).fill(1);
    free[0] = free[n - 1] = 0;
    const history = [];
    let turn = first;
    // A half turn pairs every tile of an even board with a distinct
    // partner. Following the first player's trail in rotation wins ties.
    let rotated = n % 2 === 0;
    const legal = () => choices(free, p[turn]);
    const finished = () => !board.degree(free, p[turn]);

    function prescribed() {
      return rotated && turn !== first ? n - 1 - p[first] : -1;
    }

    function move(to) {
      const from = p[turn], dir = steps[from].indexOf(to);
      if (dir < 0 || !free[to]) return false;
      history.push({side: turn, from, to, dir, rotated});
      if (turn !== first && to !== prescribed()) rotated = false;
      free[to] = 0;
      p[turn] = to;
      turn ^= 1;
      return true;
    }

    function undo() {
      const last = history.pop();
      if (!last) return;
      turn = last.side;
      p[turn] = last.from;
      free[last.to] = 1;
      rotated = last.rotated;
    }

    function knownWinner() {
      if (finished()) return turn ^ 1;
      if (!board.degree(free, p[turn ^ 1])) return turn;
      if (rotated) return first ^ 1;
      if (Math.min(w, h) === 1) return first;
      // On a square the two initial moves are equivalent by reflection.
      if ((!history.length || (w === h && history.length === 1)) && opening(w, h) === 0) return first;
      return null;
    }
    return {board, p, free, first, history, legal, move, undo, finished, prescribed,
      knownWinner, get turn() { return turn; }};
  }
  window.IceDuelMatch = {create, firstPlayer, opening};
})();
