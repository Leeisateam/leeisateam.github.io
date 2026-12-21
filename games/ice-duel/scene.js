// A static low-resolution landscape. The ice and water on the playing
// surface itself are the same textures as in Ice Melt.
(() => {
  'use strict';
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, horizon = 171;
  let seed = 517;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
  }
  function gradient(y, bottom, stops) {
    const paint = ctx.createLinearGradient(0, y, 0, bottom);
    stops.forEach((color, i) => paint.addColorStop(i / (stops.length - 1), color));
    return paint;
  }

  box(0, 0, W, horizon, gradient(0, horizon, ['#09182f', '#124568', '#66b0ba']));
  for (let i = 0; i < 210; i++) {
    const x = random() * W, y = random() * 127;
    box(x, y, 1, 1, i % 4 ? '#a5e1f99e' : '#efffff');
    if (i % 17 === 0) {
      box(x - 1, y, 3, 1, '#edffff66');
      box(x, y - 2, 1, 5, '#edffff66');
    }
  }
  for (let k = 0; k < 2; k++) {
    for (let x = 0; x < W; x++) {
      const y = 41 + 20 * k + 24 * Math.sin(x / 61 + k) - 12 * Math.sin(x / 24 + k);
      const top = y - 35 - random() * 45;
      ctx.globalAlpha = (k ? .4 : .65) * (.55 + random() * .45);
      box(x, top, 1, y - top, gradient(top, y, ['#50d5e000', '#47c8c738', '#40f2b6c9']));
      box(x, y, 1, 9, gradient(y, y + 9, ['#59ecabbd', '#77f4ec00']));
    }
  }
  ctx.globalAlpha = 1;

  // Each mountain has a jagged snow line and a shaded eastern face.
  function peak(cx, top, span, palette) {
    for (let i = -span; i <= span; i++) {
      const x = cx + i;
      const y = top + Math.floor(Math.abs(i) / span * (horizon - top) + Math.sin(x / 3) * 1.6 + random() * 1.5);
      if (y >= horizon) continue;
      const face = i > Math.sin(x / 11) * 5 ? 1 : 0;
      box(x, y, 1, horizon - y, palette[face]);
      const snow = .33 * (horizon - top) - Math.abs(i) * .37 + Math.sin(x * .43) * 3 + random() * 3;
      if (snow > 0) box(x, y, 1, Math.min(snow, horizon - y), palette[face + 2]);
    }
  }
  const distant = ['#38688d', '#264e75', '#a0cacf', '#6999ae'];
  for (let x = -20; x < W + 40; x += 50) peak(x, 113 + random() * 32, 58, distant);
  const near = ['#224869', '#112e50', '#bbdfeb', '#6795ae'];
  peak(33, 101, 66, near);
  peak(359, 91, 84, near);
  peak(-8, 130, 53, near);
  peak(389, 134, 47, near);

  box(0, horizon, W, H - horizon, gradient(horizon, H, ['#2f7895', '#124261', '#091f38']));
  box(0, horizon, W, 1, '#8ed7de');
  for (let i = 0; i < 590; i++) {
    const y = horizon + random() * (H - horizon);
    box(random() * W, y, 2 + random() * 12, 1, i % 3 ? '#79bed327' : '#081e3952');
  }
  function floe(x, y, width) {
    for (let i = 0; i < width; i++) {
      const edge = Math.min(i, width - 1 - i, width * .22);
      const cap = Math.floor(edge * .35);
      box(x + i, y - cap, 1, 2 * cap + 4, '#29698e');
      box(x + i, y - cap, 1, 2 * cap + 2, '#75b9ca');
      box(x + i, y - cap, 1, 1, '#c8f1f5');
    }
  }
  for (const args of [[-11,198,27],[23,237,14],[5,259,30],[-16,277,36],
    [346,214,25],[370,223,19],[359,265,32],[345,276,10]]) floe(...args);
})();
