// Small, reusable transparent textures. The light across the rink comes
// from the board underneath, so it doesn't restart at every tile edge.
(() => {
  'use strict';
  function texture(index, water) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    let seed = Math.imul(index + 9, 2654435761);
    const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
    function stroke(path, color, width = 1) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke(new Path2D(path));
    }
    function fill(path, color) {
      ctx.fillStyle = color;
      ctx.fill(new Path2D(path));
    }
    if (water) {
      for (let i = 0; i < 7; i++) {
        const x = random() * 96, y = 8 + random() * 112;
        stroke('M' + x + ' ' + y + 'q9-5 18-1t19-1', i % 3 ? '#1757856b' : '#3896c078', 2);
      }
      if (index % 2 === 0) {
        ctx.translate(65 * random(), 63 * random());
        fill('M18 27l13-5 8 7-16 6z M40 18l6 2-5 5z', '#80d0f68c');
      }
    } else {
      // Refraction below the surface and short glints along the edge.
      const a = 23 + random() * 75, b = 30 + random() * 64;
      fill('M0 0H128L' + a + ' ' + b + ' 0 98Z', '#bceaff17');
      fill('M0 123L' + a + ' ' + b + ' 128 50V128Z', '#001f5224');
      fill('M0 0H128L95 6 24 9 0 43Z M128 75V128H54L101 117Z', '#c6f6ff32');
      stroke('M12 4h' + (20 + random() * 62) + 'M4 12v22', '#e3ffff77', 2);
      if (index % 3 === 0) fill('M0 57L68 0h28L0 74z M0 82L107 0h6L0 87z', '#dafaff12');
      // Only a few tiles have distinct fissures.
      ctx.translate(64, 64);
      ctx.rotate(Math.floor(index / 4) * Math.PI / 2);
      ctx.translate(-64, -64);
      if (index % 4 === 1) {
        stroke('M0 39L24 28l10 5 23-15M24 28L34 0', '#0a416052', 2);
        stroke('M0 41L24 30l10 5 23-15M26 28L36 0', '#c8faff62', 1.8);
      }
      for (let i = 0; i < 10; i++) {
        const x = 8 + random() * 110, y = 7 + random() * 110;
        stroke('M' + x + ' ' + y + 'l' + (i % 3 ? '2 -1' : '8 -4'), '#ddffff52', 1.6);
      }
    }
    return 'url(' + canvas.toDataURL() + ')';
  }

  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  function glide(piece, move, width) {
    if (!motion.matches || !piece.animate) return;
    const x = (move.from % width) - (move.to % width);
    const y = Math.floor(move.to / width) - Math.floor(move.from / width);
    // Animate the sprite, leaving the button and its hit area in place.
    piece.animate([
      {transform: `translate(${x * 100}%, ${y * 100}%)`},
      {transform: `translate(${x * 42}%, ${y * 42 - 9}%) scale(1.08)`, offset: .45},
      {transform: 'none'}
    ], {duration: 145, easing: 'ease-out'});
  }

  window.IceDuelArt = {
    ice: Array.from({length: 12}, (_, i) => texture(i, false)),
    water: Array.from({length: 4}, (_, i) => texture(i, true)),
    glide
  };
})();
