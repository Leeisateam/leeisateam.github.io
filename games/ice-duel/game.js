(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const {create, firstPlayer, opening} = window.IceDuelMatch;
  const art = window.IceDuelArt;
  const names = ['Blaze', 'Amber'], colors = ['blue', 'red'];
  const accents = ['var(--player-blue)', 'var(--player-red)'];
  const defaults = {w: 9, h: 9, mode: 'solo', human: 0, first: 'auto',
    levels: [10, 10], hints: true, eval: true, sound: false};
  const form = $('settings');
  const matchStorage = window.matchStorage('ice-duel.match.v1', $('match-save-note'));
  const boardEl = $('board');
  const stage = $('stage');
  const matchEl = stage.closest('.match');
  const arrows = $('directions').querySelectorAll('button');
  const file = x => String.fromCharCode(65 + x);
  const coord = i => file(i % s.w) + (1 + Math.floor(i / s.w));
  const isAI = side => s.mode === 'watch' || (s.mode === 'solo' && side !== s.human);
  const modal = () => !!document.querySelector('dialog[open]');
  const active = () => !modal() && !document.hidden;
  const canPlay = () => active() && !g.finished() && !isAI(g.turn);
  const moveCount = n => n + (n === 1 ? ' move' : ' moves');
  let g, s, cells, paused, recorded, audio;
  let worker, timer, job = 0;
  const replies = new Map();
  const proofs = [];
  const verdict = () => g.knownWinner() ?? proofs[g.history.length] ?? null;
  function remember(side) {
    if (verdict() === null) {
      proofs[g.history.length] = side;
      assess();
    }
  }

  // Only completed games against the AI are scored. Keep the two turn
  // orders separate, since exchanging the opener can change the result.
  const storageKey = 'ice-duel.records.v1';
  let persistent = true, records = {};
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    for (const [key, value] of Object.entries(saved)) {
      if (/^\d{1,2}x\d{1,2}\|[01]\|[01]\|\d{1,2}$/.test(key) &&
          [value?.wins, value?.losses].every(n => Number.isSafeInteger(n) && n >= 0)) records[key] = value;
    }
  } catch { persistent = false; }

  function score(delta) {
    if (s.mode !== 'solo' || !g.history.length) return;
    const key = [s.w + 'x' + s.h, s.human, g.first, s.levels[1 - s.human]].join('|');
    const result = g.turn === s.human ? 'losses' : 'wins';
    const rec = records[key] ||= {wins: 0, losses: 0};
    rec[result] = Math.max(0, rec[result] + delta);
    recorded = delta > 0;
    if (!rec.wins && !rec.losses) delete records[key];
    try { localStorage.setItem(storageKey, JSON.stringify(records)); }
    catch { persistent = false; }
    updateRecord();
  }
  function updateRecord() {
    let wins = 0, losses = 0;
    for (const rec of Object.values(records)) { wins += rec.wins; losses += rec.losses; }
    $('summary').textContent = wins + ' W · ' + losses + ' L';
  }
  function showRecords() {
    $('recordNote').textContent = 'Completed games against the AI, grouped by board and turn order. ' +
      (persistent ? 'Saved in this browser.' : 'Storage is unavailable. Results last until you close this page.');
    const scores = $('scores');
    scores.replaceChildren();
    if (!Object.keys(records).length) {
      const empty = document.createElement('p');
      empty.textContent = 'Finish a game against the AI to see your record.';
      scores.append(empty);
    } else {
      const table = document.createElement('table');
      const header = table.createTHead().insertRow();
      for (const title of ['Board', 'You', 'Turn', 'AI', 'W', 'L']) {
        const th = document.createElement('th');
        th.textContent = title;
        header.append(th);
      }
      const body = table.createTBody();
      for (const [key, rec] of Object.entries(records).reverse()) {
        const [size, human, first, level] = key.split('|');
        const row = body.insertRow();
        for (const item of [size.replace('x', '×'), names[human], human === first ? '1st' : '2nd', level, rec.wins, rec.losses]) {
          row.insertCell().textContent = item;
        }
        row.cells[1].className = colors[human];
      }
      scores.append(table);
    }
    show('records');
  }

  function readMatch() {
    const saved = matchStorage.load(), options = saved?.settings;
    const between = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
    if (!options || !between(options.w, 1, 15) || !between(options.h, 1, 15) ||
        options.w * options.h < 2 || !['solo', 'local', 'watch'].includes(options.mode) ||
        ![0, 1].includes(options.human) || !['auto', '0', '1'].includes(options.first) ||
        !Array.isArray(options.levels) || options.levels.length !== 2 ||
        !options.levels.every(n => between(n, 1, 10)) ||
        !['hints', 'eval', 'sound'].every(k => typeof options[k] === 'boolean') ||
        !Array.isArray(saved.moves) || saved.moves.length > options.w * options.h - 2) return null;
    const match = create(options);
    for (const to of saved.moves) {
      if (!between(to, 0, options.w * options.h - 1) || !match.move(to)) return null;
    }
    return {settings: options, match, recorded: saved.recorded === true,
      proofs: Array.isArray(saved.proofs) ? saved.proofs.slice(0, match.history.length + 1)
        .map(side => [0, 1].includes(side) ? side : null) : []};
  }

  function saveMatch(restored = false) {
    matchStorage.save({settings: s, moves: g.history.map(move => move.to), recorded, proofs}, restored);
  }

  function tone(side, over) {
    if (!s.sound) return;
    try {
      audio ||= new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      const t = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
      const pitch = side === 0 ? 660 : 494;
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(pitch * (over ? 2 : .65), t + .09);
      gain.gain.setValueAtTime(.055, t);
      gain.gain.exponentialRampToValueAtTime(.0001, t + (over ? .42 : .14));
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + .44);
    } catch { /* Sound is optional. */ }
  }

  function fitBoard() {
    const width = stage.clientWidth, height = stage.clientHeight;
    // Leave room for two-digit ranks, the frame, and the file labels.
    const margin = width < 440 ? 46 : 64;
    const tile = Math.min(94, (width - margin) / s.w, (height - 58) / s.h);
    boardEl.style.setProperty('--tile', Math.floor(tile * 10) / 10 + 'px');
  }
  function buildBoard() {
    boardEl.replaceChildren();
    boardEl.style.setProperty('--cols', s.w);
    boardEl.style.setProperty('--rows', s.h);
    cells = [];
    for (let y = s.h - 1; y >= 0; y--) {
      for (let x = 0; x < s.w; x++) {
        const id = x + y * s.w;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tile';
        button.dataset.id = id;
        button.addEventListener('click', () => { boardEl.focus({preventScroll: true}); play(id); });
        boardEl.append(button);
        cells[id] = button;
      }
    }
    function label(text, className, prop, i) {
      const el = document.createElement('span');
      el.className = 'coord ' + className;
      el.setAttribute('aria-hidden', 'true');
      el.textContent = text;
      el.style[prop] = 'calc(var(--tile) * ' + i + ')';
      boardEl.append(el);
    }
    for (let x = 0; x < s.w; x++) label(file(x), 'file', 'left', x);
    for (let y = 0; y < s.h; y++) label(y + 1, 'rank', 'bottom', y);
    fitBoard();
  }

  function drawBoard(animate) {
    const moves = g.legal(), human = canPlay();
    const leader = g.turn ^ Number(!moves.length);
    const last = g.history.at(-1);
    // Do not reveal which moves are legal when hints are switched off.
    for (const arrow of arrows) {
      const to = g.board.steps[g.p[g.turn]][arrow.dataset.dir];
      arrow.disabled = !human || (s.hints && !moves.includes(to));
    }
    for (const [id, cell] of cells.entries()) {
      const side = g.p.indexOf(id);
      const water = side < 0 && !g.free[id];
      const legal = human && moves.includes(id);
      const sprite = water ? 'water' : 'ice';
      if (cell.dataset.sprite !== sprite) {
        cell.dataset.sprite = sprite;
        const textures = art[sprite];
        const variant = (5 * (id % s.w) + 7 * Math.floor(id / s.w) + (id >> 2)) % textures.length;
        cell.style.setProperty('--surface', textures[variant]);
      }
      let style = 'tile ' + sprite;
      if (side >= 0) {
        style += side === 0 ? ' blaze' : ' amber';
        if (side === leader) style += ' active';
        if (!cell.firstChild) {
          const piece = document.createElement('span');
          piece.className = 'spirit';
          piece.setAttribute('aria-hidden', 'true');
          cell.append(piece);
          if (animate && last?.to === id) art.glide(piece, last, s.w);
        }
      } else if (cell.firstChild) cell.replaceChildren();
      if (legal && s.hints) style += ' legal';
      if (last?.from === id) style += animate ? ' last just-melted' : ' last';
      if (cell.className !== style) cell.className = style;
      if (side >= 0 || legal || last?.from === id) {
        cell.style.setProperty('--accent', accents[side >= 0 ? side : water ? last.side : g.turn]);
      }
      if (cell.disabled === legal) cell.disabled = !legal;
      const label = coord(id) + ', ' + (side >= 0 ? names[side] : water ? 'water' : legal ? 'move here' : 'ice');
      if (cell.getAttribute('aria-label') !== label) cell.setAttribute('aria-label', label);
    }
  }

  function drawHistory() {
    const log = $('moves'), history = g.history;
    $('count').textContent = moveCount(history.length);
    $('log').classList.toggle('empty', !history.length && !g.finished());
    log.replaceChildren();
    const row = log.insertRow();
    row.insertCell().textContent = 'Start';
    for (let i = 0; i < 2; i++) {
      const side = g.first ^ i;
      $('col' + i).textContent = names[side];
      $('col' + i).className = colors[side];
      row.insertCell().textContent = coord(side === 0 ? 0 : s.w * s.h - 1);
    }
    for (let i = 0; i < history.length; i += 2) {
      const tr = log.insertRow();
      tr.insertCell().textContent = 1 + i / 2;
      for (let j = i; j < i + 2; j++) {
        const cell = tr.insertCell(), item = history[j];
        cell.textContent = item ? coord(item.from) + ' → ' + coord(item.to) : '–';
        if (j === history.length - 1) cell.className = 'current';
      }
    }
    $('log').scrollTop = $('log').scrollHeight;
  }

  function assess() {
    $('evaluation').hidden = !s.eval;
    if (!s.eval) return;
    const winner = verdict();
    let fraction, label;
    if (winner !== null) {
      label = names[winner] + (g.finished() ? ' wins' : ' can force a win');
      fraction = winner === 0 ? 1 : 0;
    } else {
      const {score} = g.board.evaluate(g.free, g.p[g.turn], g.p[g.turn ^ 1]);
      const scale = Math.max(45, g.free.reduce((a, b) => a + b) * 4);
      const edge = Math.tanh(score * (g.turn === 0 ? 1 : -1) / scale);
      fraction = .5 + .45 * edge;
      label = Math.abs(edge) < .12 ? 'Roughly even' : names[edge > 0 ? 0 : 1] + ' has the edge';
      label += ' · estimate';
    }
    $('advantage').style.width = (100 * fraction) + '%';
    $('assessment').textContent = label;
  }

  function canUndo() {
    return s.mode === 'solo' ? g.history.some(m => m.side === s.human) : g.history.length > 0;
  }
  function render(animate = false) {
    const over = g.finished(), watch = s.mode === 'watch', solo = s.mode === 'solo';
    const leader = over ? g.turn ^ 1 : g.turn;
    matchEl.dataset.leader = colors[leader];
    matchEl.classList.toggle('finished', over);
    let status = names[g.turn] + '’s turn';
    let guide = '';
    if (over) {
      status = solo ? (leader === s.human ? 'You win!' : 'Defeat!') : names[leader] + ' wins!';
      guide = names[g.turn] + (g.history.length
        ? ' ran out of moves after ' + moveCount(g.history.length) + '.'
        : ' has no legal opening move.');
    } else if (watch) {
      if (paused) status = 'Paused · ' + status;
      guide = paused ? 'Step through one move at a time.' : 'AI vs AI';
    } else if (solo) {
      status = isAI(g.turn) ? names[g.turn] + ' is thinking…' : 'Your turn · ' + names[g.turn];
    }
    $('status').textContent = status;
    $('playGuide').hidden = !!guide;
    $('directions').hidden = !!guide;
    $('matchGuide').hidden = !guide;
    $('matchGuide').textContent = guide;
    $('size').textContent = s.w + ' × ' + s.h;
    for (let i = 0; i < 2; i++) {
      $('role' + i).textContent = isAI(i) ? 'AI · Level ' + s.levels[i] : solo ? 'You' : 'Player ' + ((i ^ g.first) + 1);
    }
    $('undoBtn').disabled = !canUndo();
    $('againBtn').hidden = !over;
    $('pauseBtn').hidden = !watch || over;
    $('pauseBtn').textContent = paused ? 'Resume' : 'Pause';
    $('stepBtn').hidden = !watch || !paused || over;
    drawBoard(animate);
    assess();
    // The evaluation changes the available height for the scrolling list.
    drawHistory();
  }

  function stop() {
    job++;
    clearTimeout(timer);
    worker?.postMessage({stop: true});
    replies.clear();
  }
  function search(tasks, level, pondering, accept, start = performance.now()) {
    if (!tasks.length) return;
    try {
      if (!worker) {
        worker = window.IceDuelEngine.newWorker();
        worker.onerror = () => {
          worker?.terminate();
          worker = null;
        };
      }
      const id = job;
      worker.onmessage = ({data}) => {
        if (id === job && data.id === id) accept(data);
      };
      // A worker has its own time origin. Charge dispatch, setup and any
      // pending speculative work against the same real-time budget.
      worker.postMessage({id, w: s.w, h: s.h, tasks, pondering,
        endBy: performance.timeOrigin + start + 135,
        limit: [0, 0, 1, 2, 3, 4, 5, 7, 9, 12, 225][level]});
    } catch { /* Keep the legal move already selected on the UI thread. */ }
  }
  function ponder() {
    const other = g.turn ^ 1;
    if (!isAI(other) || s.levels[other] !== 10) {
      if (s.eval && verdict() === null) {
        const task = {a: g.p[g.turn], b: g.p[other], free: g.free, target: -1};
        search([task], 10, false, result => {
          if (Math.abs(result.score) >= 30000) remember(result.score > 0 ? g.turn : other);
        });
      }
      return;
    }
    const tasks = [], moves = g.legal();
    for (const target of moves) {
      g.move(target);
      if (g.legal().length > 1 && g.prescribed() < 0) {
        tasks.push({a: g.p[other], b: target, target, free: g.free.slice()});
      }
      g.undo();
    }
    search(tasks, 10, true, result => {
      replies.set(result.target, result);
      // Search scores are from the AI's perspective after the candidate
      // human move. One losing AI reply proves a win for the human, but
      // every human choice has to lose to prove a win for the AI.
      if (result.score <= -30000) remember(g.turn);
      else if (moves.every(v => replies.get(v)?.score >= 30000)) remember(other);
    });
  }
  function schedule(startTime = performance.now(), prepared = null, step = false) {
    if (!active() || g.finished() || (paused && !step)) return;
    if (!isAI(g.turn)) { ponder(); return; }
    const id = job, side = g.turn, level = s.levels[side];
    const moves = g.legal(), prescribed = g.prescribed();
    const a = g.p[side], b = g.p[side ^ 1];
    const random = () => moves[Math.floor(Math.random() * moves.length)];
    let best, searchNeeded = false;
    // A diagonal reflection exchanges the two first moves on a square.
    const symmetric = !g.history.length && s.w === s.h;
    if (moves.length === 1 || (level === 10 && symmetric)) best = {move: moves[0]};
    else if (level === 10 && moves.includes(prescribed)) best = {move: prescribed};
    else if (level === 1 || (level <= 4 && Math.random() < [0, 1, .48, .28, .12][level])) {
      best = {move: random()};
    } else {
      best = prepared && moves.includes(prepared.move) ? prepared : g.board.quick(g.free, a, b);
      searchNeeded = level >= 3 && Math.abs(best.score) < 30000;
    }

    // Leave time for rendering inside a 200 ms turn even if the worker
    // is unavailable. Play solved or simple replies sooner in solo mode.
    const watching = s.mode === 'watch' && !step;
    function commit() {
      if (id !== job || !active() || (paused && !step)) return;
      const forced = Math.abs(best.score) >= 30000 ? (best.score > 0 ? side : side ^ 1) : null;
      makeMove(best.move, forced);
    }
    function playAfter(ms) {
      clearTimeout(timer);
      timer = setTimeout(commit, Math.max(0, startTime + ms - performance.now()));
    }
    playAfter(searchNeeded || watching ? 160 : 45);
    if (searchNeeded) {
      search([{a, b, free: g.free, target: -1}], level, false, result => {
        if (result.done) {
          if (!watching) playAfter(45);
        } else if (moves.includes(result.move) &&
            (result.depth >= best.depth || Math.abs(result.score) >= 30000)) {
          best = result;
        }
      }, startTime);
    }
  }

  function makeMove(to, forced = null) {
    const started = performance.now(), ready = replies.get(to);
    // A forced loss stays lost after any move by the losing player.
    const previous = verdict();
    if (!g.move(to)) return;
    proofs[g.history.length] = previous === g.turn ? previous : forced;
    stop();
    if (g.finished()) score(1);
    tone(g.turn ^ 1, g.finished());
    render(true);
    saveMatch();
    schedule(started, ready);
  }
  function play(to) {
    if (canPlay()) makeMove(to);
  }
  function startGame(settings, saved = null) {
    stop();
    s = settings;
    g = saved?.match ?? create(s);
    proofs.splice(0, proofs.length, ...(saved?.proofs ?? []));
    paused = Boolean(saved && s.mode === 'watch');
    recorded = Boolean(saved?.recorded && s.mode === 'solo' && g.finished() && g.history.length);
    buildBoard();
    render();
    saveMatch(Boolean(saved));
    schedule();
  }
  function undo() {
    if (!canUndo() || modal()) return;
    stop();
    if (recorded) score(-1);
    do { g.undo(); } while (s.mode === 'solo' && g.turn !== s.human);
    proofs.length = g.history.length + 1;
    if (s.mode === 'watch') paused = true;
    render();
    saveMatch();
    schedule();
  }

  function readSettings() {
    return {
      w: $('width').valueAsNumber, h: $('height').valueAsNumber,
      mode: form.elements.mode.value, human: Number(form.elements.human.value),
      first: form.elements.first.value, levels: [$('level0').valueAsNumber, $('level1').valueAsNumber],
      hints: $('hints').checked, eval: $('eval').checked, sound: $('sound').checked
    };
  }
  function setForm(options) {
    $('width').value = options.w;
    $('height').value = options.h;
    for (const field of ['mode', 'human', 'first']) form.elements[field].value = String(options[field]);
    for (const field of ['hints', 'eval', 'sound']) $(field).checked = options[field];
    $('level0').value = options.levels[0];
    $('level1').value = options.levels[1];
    preview();
  }
  function preview() {
    const options = readSettings();
    const {w, h, mode, levels, human} = options;
    $('humanField').hidden = mode !== 'solo';
    for (let i = 0; i < 2; i++) {
      const slider = $('level' + i);
      slider.parentElement.hidden = mode === 'local' || (mode === 'solo' && human === i);
      slider.nextElementSibling.value = levels[i];
    }
    for (const item of ['width', 'height']) {
      const field = $(item);
      field.previousElementSibling.disabled = field.valueAsNumber <= 1;
      field.nextElementSibling.disabled = field.valueAsNumber >= 15;
    }
    const bad = ![w, h].every(x => Number.isInteger(x) && x >= 1 && x <= 15);
    $('start').disabled = bad || w * h === 1;
    if (bad) $('opening').textContent = 'Choose a width and height from 1 to 15.';
    else if (w * h === 1) $('opening').textContent = 'The players need two different starting tiles.';
    else {
      const first = firstPlayer(options);
      const result = opening(w, h);
      $('opening').textContent = names[first] + ' moves first. ' +
        (w * h === 2 ? 'There are no moves, so the second player wins immediately.' :
          result === null ? 'The winning side is unknown here.' :
            names[first ^ result] + ' can force a win with perfect play.');
    }
  }
  function show(id) {
    stop();
    $(id).returnValue = '';
    $(id).showModal();
    $(id).scrollTop = 0;
  }
  function resume() {
    stop();
    if (active()) {
      render();
      schedule();
    }
  }
  for (const close of document.querySelectorAll('[data-close]')) {
    close.addEventListener('click', () => close.closest('dialog').close());
  }
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('close', () => {
      if (dialog.returnValue !== 'new') resume();
    });
  }
  for (const button of form.querySelectorAll('[data-change]')) {
    button.addEventListener('click', () => {
      const input = button.parentElement.querySelector('input');
      input.stepUp(Number(button.dataset.change));
      preview();
    });
  }
  form.addEventListener('input', preview);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if ($('start').disabled) return;
    const options = readSettings();
    $('setup').close('new');
    startGame(options);
  });
  $('defaults').addEventListener('click', () => setForm(defaults));
  $('newBtn').addEventListener('click', () => { setForm(s); show('setup'); });
  $('rulesBtn').addEventListener('click', () => show('rules'));
  $('recordsBtn').addEventListener('click', showRecords);
  $('undoBtn').addEventListener('click', undo);
  $('againBtn').addEventListener('click', () => startGame(s));
  $('pauseBtn').addEventListener('click', () => {
    stop();
    paused = !paused;
    render();
    schedule();
  });
  $('stepBtn').addEventListener('click', () => {
    if (paused && !g.finished()) {
      stop();
      schedule(performance.now(), null, true);
    }
  });
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', event => { if (event.persisted) resume(); });
  function moveInDirection(dir) {
    boardEl.focus({preventScroll: true});
    play(g.board.steps[g.p[g.turn]][dir]);
  }
  for (const arrow of arrows) {
    arrow.addEventListener('click', () => moveInDirection(arrow.dataset.dir));
  }
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey || !active()) return;
    // Play immediately on page load and after using a game button. Leave
    // navigation, editing, history scrolling and save conflicts alone.
    const target = event.target;
    if (target.isContentEditable ||
        target.closest('a, input, textarea, select, [role="textbox"], #log, .match-save-area')) return;

    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key !== 'z' || (event.ctrlKey && event.metaKey) || !canUndo()) return;
      event.preventDefault();
      if (event.repeat) return;
      boardEl.focus({preventScroll: true});
      undo();
      return;
    }
    const dir = {arrowright: 0, d: 0, arrowup: 1, w: 1, arrowleft: 2, a: 2, arrowdown: 3, s: 3}[key];
    if (dir !== undefined && canPlay()) {
      event.preventDefault();
      if (!event.repeat) moveInDirection(dir);
    }
  });
  updateRecord();
  const saved = readMatch();
  startGame(saved?.settings ?? defaults, saved);
  new ResizeObserver(fitBoard).observe(stage);
})();
