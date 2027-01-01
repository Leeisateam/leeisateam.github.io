// Coordinates are measured from the lower-left square. Vertex 0 is the start.
const Winding = (() => {
  "use strict";
  const four = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const moves = {
    four,
    king: [...four, [1, 1], [1, -1], [-1, 1], [-1, -1]],
    knight: [[2, 1], [1, 2], [-2, 1], [-1, 2], [2, -1], [1, -2], [-2, -1], [-1, -2]]
  };

  // Signed change of argument in turns. No legal edge goes through the origin.
  function turn(x, y, dx, dy) {
    return Math.atan2(x * dy - y * dx, x * (x + dx) + y * (y + dy)) / (2 * Math.PI);
  }

  function graph(n, piece) {
    const m = (n - 1) / 2;
    return Array.from({ length: n * n }, (_, i) => {
      const x = i % n, y = Math.floor(i / n);
      const edges = [];
      if (x === m && y === m) return edges;
      for (const [dx, dy] of moves[piece]) {
        const a = x + dx, b = y + dy;
        if (a < 0 || b < 0 || a >= n || b >= n || (a === m && b === m)) continue;
        edges.push({ to: a + b * n, delta: turn(x - m, y - m, dx, dy) });
      }
      return edges;
    });
  }

  // Batch trials need only the total. Playback also records the visited sites.
  function sample(edges, path, random = Math.random) {
    let vertex = 0, turns = 0;
    do {
      const choices = edges[vertex];
      const step = choices[Math.floor(random() * choices.length)];
      vertex = step.to;
      turns += step.delta;
      if (path) path.push(vertex);
    } while (vertex !== 0);
    return Math.round(turns) || 0; // Normalise negative zero after cancellation.
  }

  const outside = [0, 1, 2, 3, 9, 14, 19, 23, 22, 21, 15, 10, 5];
  const examples = {
    lap: { n: 5, piece: "king", path: [...outside, 0] },
    cancel: { n: 5, piece: "king", path: [...outside, 6, 11, 16, 17, 18, 13, 8, 7, 6, 0] },
    star: { n: 3, piece: "knight", path: [0, 5, 6, 1, 8, 3, 2, 7, 0] }
  };
  return { graph, turn, sample, examples };
})();

if (typeof module !== "undefined") module.exports = Winding;
