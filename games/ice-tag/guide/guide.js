// Diagrams are local to this article. No match state, records or workers.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const { createEngine } = window.IceTagEngine;
  const art = window.IceArt;

  // The article's boards are diagrams with separate native controls.
  // Put their equivalent text on the image for non-visual readers.
  function draw(id, width, height, top, describe, label) {
    const board = byId(id);
    const grid = document.createDocumentFragment();
    function cell(type, text = '') {
      const el = document.createElement('span');
      el.className = type;
      el.textContent = text;
      grid.append(el);
      return el;
    }
    board.style.setProperty('--cols', width);
    board.setAttribute('aria-label', label);
    cell('axis');
    for (let x = 0; x < width; x++) cell('axis', String.fromCharCode(65 + x));
    for (let y = 0; y < height; y++) {
      cell('axis', top - y);
      for (let x = 0; x < width; x++) {
        const { type = '', mark, piece } = describe(x, y, y*width + x);
        const el = cell('square ' + type, mark);
        const tiles = type === 'water' ? art.water : art.ice;
        if (!type || type === 'water') el.style.backgroundImage = 'url(' + tiles[(x + y*3) % tiles.length] + ')';
        if (piece) {
          const img = document.createElement('img');
          img.src = art[piece];
          img.alt = '';
          el.append(img);
        }
      }
    }
    board.replaceChildren(grid);
  }

  const puzzle = ['..........#', '....#.....#', '....#.....#', '....##....#', '....##....#'];
  function fork(side) {
    const west = side === 'west';
    const pos = !side ? 5 : west ? 3 : 7;
    const description = side
      ? 'Amber closes F11. Rockhopper is on ' + (west ? 'D11 in the west.' : 'H11 in the east.')
      : 'Rockhopper on F11, Amber on F10. The only connection is F11.';
    draw('fork-board', 11, 5, 11, (x, y, p) => {
      if (p === pos) return { piece:'runner', type:'chosen' };
      if (p === (side ? 5 : 16)) return { piece:'chaser', type:'flame' };
      if (puzzle[y][x] === '#' || p === 16) return { type:'water' };
      if (!side && (p === 3 || p === 7)) return { type:'target', mark:p === 3 ? 'D' : 'H' };
      if (side && (west ? x < 5 : x >= 5)) return { type:'chosen' };
      return {};
    }, description + ' The bottom six rows are cropped.');
    if (side) {
      byId('fork-result').textContent = west
        ? 'D11 guarantees 13 rounds. Amber has closed the gap. The highlighted 21 tiles are yours.'
        : 'H11 guarantees 12 rounds. These 21 tiles give you one fewer round than the west side.';
    }
    for (const button of document.querySelectorAll('[data-side]')) {
      button.setAttribute('aria-pressed', String(button.dataset.side === side));
    }
  }
  for (const button of document.querySelectorAll('[data-side]')) {
    button.addEventListener('click', () => fork(button.dataset.side));
  }
  fork(null);
  byId('puzzle').querySelector('.choices').hidden = false;

  // This endgame figure uses the masks verified by check_ice_tag_guide.js.
  // Keep the expensive 13-round calculation off the article's main thread.
  function variation(extra) {
    const east = new Set([6,7,8,9,18,19,20,29,30]);
    const middle = extra === 38;
    const coord = 'F' + (11 - Math.floor(extra / 11));
    const message = middle ? 'F8 gives 21 west and 9 east. D11 and H11 tie.'
      : coord + ' gives 21 west and none east. D11 wins.';
    draw('variation-board', 11, 5, 11, (x,y,p) => {
      if (p === 16) return { type:'flame', piece:'chaser' };
      if (p === extra) return { type:'target', mark:'+' };
      if (p === 27 || puzzle[y][x] === '#') return { type:'water' };
      if (x < 5 || (middle && east.has(p))) return { type:'chosen', mark:'✓' };
      return {};
    }, message + ' The plus sign marks the extra tile.');
    byId('variation-result').textContent = message;
    for (const btn of document.querySelectorAll('[data-extra]')) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.extra) === extra));
    }
  }
  for (const btn of document.querySelectorAll('[data-extra]')) {
    btn.addEventListener('click', () => variation(Number(btn.dataset.extra)));
  }
  variation(38);
  byId('variation').hidden = false;

  // Only the tiny board uses the recursive search, at most six rounds deep.
  const tiny = createEngine(3);
  const names = ['A3','B3','C3','A2','B2','C2','A1','B1','C1'];
  function survival() {
    const j = Number(byId('depth').value);
    const position = Number(byId('position').value);
    const b = position === 2 ? 7 : 4;
    const water = position ? tiny.bits[1] | tiny.bits[4] : 0n;
    const live = tiny.ALL & ~water & ~tiny.bits[b];
    const ends = tiny.Q(live, b, j);
    const starts = tiny.W(live, b, j);
    function show(id, mask, kind) {
      const squares = tiny.list(mask).map(p => names[p]);
      draw(id, 3, 3, 3, (x,y,p) => {
        if (p === b) return { piece:'chaser', type:'flame' };
        if (water & tiny.bits[p]) return { type:'water' };
        return mask & tiny.bits[p] ? { type:'chosen', mark:'✓' } : {};
      }, 'Amber at ' + names[b] + '. Good ' + kind + ' for horizon ' + j + ' — ' + (squares.join(', ') || 'none') + '.');
      return squares.length;
    }
    const q = show('endpoints', ends, 'endpoints');
    const w = show('starts', starts, 'starts');
    byId('depth-label').textContent = j;
    byId('small-result').textContent = q
      ? q + ' qualifying endpoints and ' + w + ' winning starts. ' +
        (position === 1 && j > 1 ? 'Only the bottom corners work as endpoints.' : 'Try increasing the horizon.')
      : 'No endpoint survives this long. Lower the horizon to see when escapes become possible.';
  }
  byId('position').addEventListener('change', survival);
  byId('depth').addEventListener('input', survival);
  survival();
  byId('little').hidden = false;

  function sweep() {
    const turn = Number(byId('turn').value);
    const yNow = Math.abs(4 - turn);
    const melted = new Set();
    for (let t = 0; t < turn; t++) melted.add(Math.abs(4 - t));
    const blocked = new Set([...melted, yNow]).size;
    const gaps = 9 - blocked;
    const message = 'Amber at E' + (9 - yNow) + '. ' + melted.size + ' melted, ' +
      (gaps ? gaps + (gaps === 1 ? ' opening remains.' : ' openings remain.') : 'no openings. Each side has 36 tiles.');
    draw('sweep-board', 9, 9, 9, (x,y) => {
      if (x !== 4) return {};
      if (y === yNow) return { type:'flame', piece:'chaser' };
      return melted.has(y) ? { type:'water' } : { type:'target', mark:'·' };
    }, message + ' The sweep follows column E. Dots mark open crossings.');
    byId('turn-label').textContent = turn;
    byId('sweep-result').textContent = message;
    for (const btn of document.querySelectorAll('[data-turn]')) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.turn) === turn));
    }
  }
  byId('turn').addEventListener('input', sweep);
  for (const btn of document.querySelectorAll('[data-turn]')) {
    btn.addEventListener('click', () => {
      byId('turn').value = btn.dataset.turn;
      sweep();
    });
  }
  sweep();
  byId('sweep').hidden = false;

  const { rect } = createEngine(9);
  function cut() {
    const i = Number(byId('column').value);
    const cost = i + 3;
    const left = rect[i - 1][3], right = rect[9 - i][4];
    const total = cost + Math.max(left, right);
    const label = 'Cross column ' + i + '. Left ' + (i-1) + ' × 3, right ' + (9-i) + ' × 4.';
    draw('rect-board', 9, 4, 4, (x,y) => {
      if (x === i-1 && y === 0) return { type:'flame', piece:'chaser' };
      if (x === i-1 || (x < i-1 && y === 3)) return { type:'trail', mark:'•' };
      return x < i-1 ? { type:'chosen', mark:'L' } : { type:'target', mark:'R' };
    }, label);
    byId('column-label').textContent = i;
    byId('rect-result').textContent = label + ' ' + cost + ' + max(' + left + ', ' + right + ') = ' + total +
      ' moves. ' + (total === rect[9][4] ? 'Optimal for this family of cuts.' : (total - rect[9][4]) + ' above the best bound.');
  }
  byId('column').addEventListener('input', cut);
  cut();
  byId('rectangle').hidden = false;
})();
