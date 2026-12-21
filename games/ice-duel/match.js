(() => {
  'use strict';
  const {roots, rows} = window.IceDuelBook;
  const shape = (w, h) => Math.min(w, h) + 'x' + Math.max(w, h);

  // Result is relative to the opener. An unproved odd case stays unknown.
  function opening(w, h) {
    if (w * h % 2 === 0) return 1;
    return Math.min(w, h) === 1 || roots[shape(w, h)] ? 0 : null;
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
    // Normalize the opening corner, then transpose if the board is tall.
    // The book's direction codes are E=0, N=1, W=2, S=3.
    let policy = {
      id: roots[shape(w, h)] || 0,
      transform: (first * 2) ^ Number(w < h),
      rotated: n % 2 === 0
    };
    const legal = () => choices(free, p[turn]);
    const finished = () => !board.degree(free, p[turn]);

    function prescribed() {
      if (policy.rotated && turn !== first) return n - 1 - p[first];
      if (!policy.id || turn !== first) return -1;
      const {id, transform} = policy;
      let dir;
      if (id >= 4) {
        dir = rows[5 * id];
      } else if (id === 2 || id === 3) {
        // The opposing move is reflected across a horizontal or vertical
        // line. Flip its sign only when it is perpendicular to the line.
        dir = history[history.length - 1].dir ^ transform;
        const flip = id === 2 ? 1 : 0;
        if ((dir & 1) === flip) dir ^= 2;
      } else return -1;
      return steps[p[first]][dir ^ transform];
    }

    function move(to) {
      const from = p[turn], dir = steps[from].indexOf(to);
      if (dir < 0 || !free[to]) return false;
      const before = {...policy};
      if (turn === first) {
        if (policy.id && to !== prescribed()) {
          // Both first steps on a square are equivalent.
          if (w === h && !history.length) policy.transform ^= 1;
          if (to !== prescribed()) policy.id = 0;
        }
      } else {
        if (policy.rotated && to !== prescribed()) policy.rotated = false;
        if (policy.id >= 4) policy.id = rows[5 * policy.id + 1 + (dir ^ policy.transform)];
      }
      history.push({side: turn, from, to, dir, before});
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
      policy = last.before;
    }

    function knownWinner() {
      if (finished()) return turn ^ 1;
      if (!board.degree(free, p[turn ^ 1])) return turn;
      if (policy.rotated) return first ^ 1;
      if (policy.id || Math.min(w, h) === 1) return first;
      return null;
    }
    return {board, p, free, first, history, legal, move, undo, finished, prescribed,
      knownWinner, get turn() { return turn; }};
  }
  window.IceDuelMatch = {create, firstPlayer, opening};
})();
