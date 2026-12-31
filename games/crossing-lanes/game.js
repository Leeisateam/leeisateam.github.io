(() => {
  "use strict";

  const engine = window.CrossingEngine;
  const scriptURL = document.currentScript.src;
  const players = ["Blue", "Red"];
  const strengths = { casual: "Casual", standard: "Standard", expert: "Expert" };
  const MIN_SIZE = 3;
  // Opening winners from the puzzle's verified sizes. Size 9 is open.
  const openingWinner = { 3: 1, 4: 0, 5: 1, 6: 0, 7: 1, 8: 0 };
  const defaultSettings = { n: 5, mode: "solo", sideChoice: "auto", human: 1, strength: "standard" };
  const storageKey = "crossing-lanes:match:v1";
  const recordsKey = "crossing-lanes:expert-records:v2";
  const legacyRecordsKey = "crossing-lanes:expert-records:v1";
  const speeds = { fast: 140, normal: 650, slow: 1400 };
  const strengthFor = side => config.mode === "ai" ? (side === 0 ? config.aiBlue : config.aiRed) : config.strength;
  const cleanStrength = value => Object.prototype.hasOwnProperty.call(strengths, value) ? value : "standard";
  const get = id => document.getElementById(id);
  const matchStorage = window.matchStorage(storageKey, get("match-save-note"));
  const board = get("board");
  const turnBar = get("turn-bar");
  const turnToken = get("turn-token");
  const boardBadge = get("board-badge");
  const turnTitle = get("turn-title");
  const turnDescription = get("turn-description");
  const hintButton = get("hint");
  const hintNote = get("hint-note");
  const analysisPanel = get("analysis-panel");
  const historyScroll = get("history-scroll");
  const moveList = get("move-list");
  const settingsPanel = get("setup");
  const settingsForm = get("game-settings");
  const rulesDialog = get("rules");
  const chart = get("evaluation-chart");
  const editorDialog = get("editor");
  const editorBoard = get("editor-board");
  const reviewPanel = get("review-panel");
  const expertRecords = readRecords();

  let config;
  let positions;
  let moves;
  let cursor;
  let drawnSize = 0;
  let cells = [];
  let keyboardIndex = 0;
  let cueCells = [];
  let renderedHistory = null;
  let evaluationCache = new Map();
  let activeSearch = null;
  let botTimer = 0;
  let currentHint = null;
  let boardFeedback = "";
  let customStart = false;
  let aiPaused = false;
  let editorPosition = null;
  let editorSelected = null;
  let reviewChecked = new Set();
  let ponderCache = new Map();
  let workerUnavailable = false;
  let idleWorker = null;
  const movingPieces = new Map();

  // The board remains playable throughout an effect. Never wait for a frame
  // or sound to finish before accepting a move or starting an engine search.
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const soundButton = get("sound");
  const SoundContext = window.AudioContext || window.webkitAudioContext;
  let audio;
  let soundEnabled = false;

  function sound(start, end, duration) {
    if (!soundEnabled || audio?.state !== "running") return;
    const time = audio.currentTime;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(start, time);
    tone.frequency.exponentialRampToValueAtTime(end, time + duration);
    volume.gain.setValueAtTime(0, time);
    volume.gain.linearRampToValueAtTime(.115, time + .005);
    volume.gain.exponentialRampToValueAtTime(.0001, time + duration);
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(time + duration);
  }

  soundButton.hidden = !SoundContext;
  soundButton.addEventListener("click", async () => {
    try {
      audio ??= new SoundContext();
      soundEnabled = !soundEnabled;
      soundButton.setAttribute("aria-pressed", String(soundEnabled));
      soundButton.title = soundEnabled ? "Mute sound effects" : "Turn on sound effects";
      if (soundEnabled) {
        await audio.resume();
        sound(320, 900, .15);
      }
    } catch {
      soundEnabled = false;
      soundButton.hidden = true;
    }
  });

  const view = () => positions[cursor];
  const live = () => cursor === moves.length;
  const modalOpen = () => settingsPanel.open || rulesDialog.open || editorDialog.open;
  const botTurn = () => live() && (config.mode === "ai" || (config.mode === "solo" && view().turn !== config.human));
  const canPlay = () => live() && config.mode !== "ai" && !botTurn() && !modalOpen();
  const gameFinished = () => !engine.legalMoves(positions.at(-1)).length;
  const positionKey = p => [p.n, p.turn, ...p.blue, ...p.red].join(",");
  const ponderKey = p => strengthFor(p.turn) + ":" + positionKey(p);
  const fileMode = location.protocol === "file:";
  const coordinate = ([x, y]) => String.fromCharCode(97 + x) + (y + 1);
  const moveText = move => coordinate(move.from) + "–" + coordinate(move.to);
  const sideClass = side => side === 0 ? "blue" : "red";
  const countText = (count, singular) => `${count} ${singular}${count === 1 ? "" : "s"}`;

  function validSettings(raw, preserveLegacySide = false) {
    const size = Number(raw?.n);
    const n = Number.isInteger(size) && size >= MIN_SIZE && size <= engine.MAX_SIZE ? size : defaultSettings.n;
    let sideChoice = raw?.sideChoice;
    if (!["auto", "0", "1"].includes(sideChoice)) {
      sideChoice = preserveLegacySide && (raw?.human === 0 || raw?.human === 1) ? String(raw.human) : "auto";
    }
    return {
      n,
      mode: ["local", "ai"].includes(raw?.mode) ? raw.mode : "solo",
      sideChoice,
      human: sideChoice === "auto" ? openingWinner[n] ?? 0 : Number(sideChoice),
      strength: cleanStrength(raw?.strength),
      aiBlue: cleanStrength(raw?.aiBlue),
      aiRed: cleanStrength(raw?.aiRed),
      speed: Object.prototype.hasOwnProperty.call(speeds, raw?.speed) ? raw.speed : "normal"
    };
  }

  function readRecords() {
    try {
      const saved = JSON.parse(localStorage.getItem(recordsKey) || "{}") || {};
      const legacy = JSON.parse(localStorage.getItem(legacyRecordsKey) || "{}") || {};
      const records = {};
      for (const key of new Set([...Object.keys(saved), ...Object.keys(legacy)])) {
        if (!/^[3-9]:[01]$/.test(key)) continue;
        const n = Number(key[0]);
        const valid = count => Number.isInteger(count) && count > 0 && count <= 2 * (n - 1) ** 2;
        const old = legacy[key];
        const entry = saved[key];
        const wins = [entry?.win, old?.won === true ? old.moves : null].filter(valid);
        const losses = [entry?.loss, old?.won === false ? old.moves : null].filter(valid);
        if (wins.length || losses.length) records[key] = {
          win: wins.length ? Math.min(...wins) : null,
          loss: losses.length ? Math.max(...losses) : null
        };
      }
      return records;
    } catch {
      return {};
    }
  }

  function renderRecords() {
    const content = document.createDocumentFragment();
    for (const [key, record] of Object.entries(expertRecords).sort(([a], [b]) => a.localeCompare(b))) {
      const [n, side] = key.split(":").map(Number);
      const row = document.createElement("tr");
      for (const value of [`${n} × ${n}`, players[side], record.win ?? "—", record.loss ?? "—"]) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      }
      content.append(row);
    }
    const hasRecords = Boolean(content.childElementCount);
    get("records-table").hidden = !hasRecords;
    get("records-empty").hidden = hasRecords;
    get("records-list").replaceChildren(content);
  }

  function recordExpertFinish(position) {
    if (customStart || config.mode !== "solo" || config.strength !== "expert" ||
        !moves.length || engine.legalMoves(position).length) return;
    const key = `${config.n}:${config.human}`;
    const record = expertRecords[key] ?? { win: null, loss: null };
    const won = position.turn !== config.human;
    if (won) record.win = record.win === null ? moves.length : Math.min(record.win, moves.length);
    else record.loss = record.loss === null ? moves.length : Math.max(record.loss, moves.length);
    expertRecords[key] = record;
    try {
      localStorage.setItem(recordsKey, JSON.stringify(expertRecords));
    } catch {
      // Keep the records for this session if storage is unavailable.
    }
    renderRecords();
  }

  function persist() {
    matchStorage.save({ settings: config, start: customStart ? positions[0] : undefined, lanes: moves.map(move => move.lane) });
  }

  function readSaved() {
    try {
      const raw = matchStorage.load();
      const settings = validSettings(raw?.settings, Boolean(raw?.lanes?.length));
      const game = raw?.settings?.n === settings.n ? engine.loadHistory(settings.n, raw.lanes, raw.start) : null;
      return { settings, game, custom: Boolean(game && raw.start) };
    } catch {
      return { settings: { ...defaultSettings }, game: null };
    }
  }

  function loadMatch(settings, history, custom = false, paused = false) {
    cancelWork();
    cancelAnimation();
    config = validSettings(settings);
    customStart = custom;
    aiPaused = paused;
    workerUnavailable = false;
    ponderCache = new Map();
    reviewChecked = new Set();
    reviewPanel.open = false;
    const game = history ?? engine.loadHistory(config.n, []);
    positions = game.positions;
    moves = game.moves;
    cursor = moves.length;
    evaluationCache = new Map();
    currentHint = null;
    boardFeedback = "";
    persist();
    update();
    if (!moves.length && !custom && !reducedMotion.matches) {
      for (const { piece, occupant } of cells) {
        if (!occupant) continue;
        piece.animate?.([{ transform: "scale(.75)" }, { transform: "scale(1.08)" },
          { transform: "none" }], { duration: 150, delay: 8 * occupant.lane, fill: "backwards" });
      }
    }
  }

  function makePiece(className) {
    const token = document.createElement("span");
    token.className = className;
    token.setAttribute("aria-hidden", "true");
    const arrow = document.createElement("i");
    arrow.className = "arrow";
    token.append(arrow);
    return token;
  }

  function cellIndex(x, y) {
    return (config.n - 1 - y) * config.n + x;
  }

  function buildBoard(n) {
    drawnSize = n;
    document.documentElement.style.setProperty("--n", n);
    board.setAttribute("aria-rowcount", String(n));
    board.setAttribute("aria-colcount", String(n));
    const columns = get("column-labels");
    const rows = get("row-labels");
    board.replaceChildren();
    for (const edge of document.querySelectorAll(".edge-legend")) {
      edge.replaceChildren(...Array.from({ length: n }, () => document.createElement("span")));
    }
    columns.replaceChildren();
    rows.replaceChildren();
    cells = [];
    cueCells = [];

    for (let x = 0; x < n; x += 1) {
      const label = document.createElement("span");
      label.textContent = String.fromCharCode(97 + x);
      columns.append(label);
    }
    for (let y = n - 1; y >= 0; y -= 1) {
      const label = document.createElement("span");
      label.textContent = y + 1;
      rows.append(label);

      const row = document.createElement("div");
      row.className = "board-row";
      row.setAttribute("role", "row");
      for (let x = 0; x < n; x += 1) {
        const wrapper = document.createElement("div");
        wrapper.className = "grid-cell";
        wrapper.setAttribute("role", "gridcell");
        const button = document.createElement("button");
        button.type = "button";
        const tileClass = [
          "cell", (x + y) % 2 ? "alt" : "", y === n - 1 ? "top-edge" : "",
          x === n - 1 ? "right-edge" : "", x === 0 && y === 0 ? "corner" : ""
        ].filter(Boolean).join(" ");
        button.className = tileClass;
        button.dataset.index = cells.length;
        button.tabIndex = -1;
        const piece = makePiece("piece");
        piece.hidden = true;
        button.append(piece);
        wrapper.append(button);
        row.append(wrapper);
        cells.push({ button, piece, x, y, tileClass, lane: 0, occupant: null });
      }
      board.append(row);
    }
    keyboardIndex = cellIndex(1, 0);
  }

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function renderBoard(position, legal) {
    const n = position.n;
    if (drawnSize !== n) buildBoard(n);
    setText(boardBadge, `${n} × ${n}`);
    clearCue();
    const occupied = Array(n * n).fill(null);
    for (let lane = 1; lane < n; lane += 1) {
      occupied[cellIndex(lane, position.blue[lane])] = { side: 0, lane, distance: position.blue[lane] };
      occupied[cellIndex(position.red[lane], lane)] = { side: 1, lane, distance: position.red[lane] };
    }

    const movable = [0, 1].map(side => new Set(side === position.turn ? legal : engine.legalMoves(position, side)));
    const starts = new Map();
    const destinations = new Map();
    if (canPlay()) {
      for (const lane of legal) {
        const move = engine.moveDetails(position, lane);
        starts.set(cellIndex(...move.from), lane);
        destinations.set(cellIndex(...move.to), lane);
      }
    }
    const last = moves[cursor - 1];
    if (last) board.style.setProperty("--last", last.side === 0 ? "#53cfff" : "#ff7488");
    const lastFrom = last ? cellIndex(...last.from) : -1;
    const lastTo = last ? cellIndex(...last.to) : -1;
    const hintSquares = currentHint?.position === position ? currentHint.squares : null;

    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      const { button, piece, x, y, tileClass } = cell;
      const occupant = occupied[i];
      const origin = starts.get(i);
      const target = destinations.get(i);
      const hint = hintSquares?.get(i);
      const finished = occupant?.distance === n - 1;
      const suffix = [];
      if (origin) suffix.push("origin");
      if (target) suffix.push("target");
      if (i === lastFrom) suffix.push("last-from");
      if (i === lastTo) suffix.push("last-to");
      if (hint) suffix.push(hint);
      button.className = suffix.length ? tileClass + " " + suffix.join(" ") : tileClass;
      cell.lane = origin || target || 0;
      cell.occupant = occupant;
      button.dataset.side = occupant?.side ?? position.turn;
      button.setAttribute("aria-disabled", cell.lane ? "false" : "true");
      button.tabIndex = i === keyboardIndex ? 0 : -1;
      piece.hidden = !occupant;
      const blocked = occupant && !movable[occupant.side].has(occupant.lane);
      if (occupant) piece.className = `piece ${sideClass(occupant.side)}${finished ? " finished" : ""}${blocked ? " immovable" : ""}`;
      const label = [coordinate([x, y])];
      if (occupant) label.push(`${players[occupant.side]} piece${finished ? " at its edge" : blocked ? ", blocked" : ""}`);
      if (!occupant && !target) label.push("empty");
      if (origin) label.push("can move");
      if (target) label.push(`destination for ${players[position.turn]}`);
      if (i === lastTo) label.push("last move");
      if (hint) label.push("hint");
      button.setAttribute("aria-label", label.join(", "));
    }
  }

  function renderStatus(position, legal) {
    const won = legal.length === 0;
    const side = won ? 1 - position.turn : position.turn;
    turnBar.dataset.thinking = String(!won && botTurn() && !aiPaused);
    turnBar.dataset.side = side;
    turnBar.dataset.result = String(won && live());
    turnToken.className = "turn-token " + sideClass(side);
    let title;
    let description;
    if (!live()) {
      title = cursor === 0 ? "Starting position" : `Reviewing move ${cursor}`;
      description = won ? `${players[side]} won here.` : `${players[position.turn]} to move. Select Live to return.`;
    } else if (won) {
      const moveCount = countText(moves.length, "move");
      if (config.mode === "solo") {
        const humanWon = side === config.human;
        title = humanWon ? "Victory!" : "Defeat!";
        description = `You ${humanWon ? "won" : "lost"} after ${moveCount}.`;
      } else {
        title = `${players[side]} wins`;
        description = `${players[position.turn]} is out of legal moves after ${moveCount}.`;
      }
    } else if (botTurn()) {
      title = aiPaused ? "Paused" : "AI is thinking…";
      description = config.mode === "ai" ? `${players[side]} to move · ${strengths[strengthFor(side)]}` : `The AI plays ${players[side]}.`;
    } else {
      title = config.mode === "solo" ? "Your turn" : `${players[side]} to move`;
      const direction = side === 0 ? "up" : "right";
      description = boardFeedback || `Move one ${sideClass(side)} piece ${direction}.`;
    }
    setText(turnTitle, title);
    setText(turnDescription, description);
    setText(get("match-mode"), (config.mode === "local" ? "Two players" : config.mode === "ai" ? "AI vs AI" : `Vs AI · ${strengths[config.strength]}`) + (customStart ? " · Custom" : ""));
    get("rematch").hidden = !won || !live();
    get("ai-controls").hidden = config.mode !== "ai" || won || !live() || settingsPanel.open;
    setText(get("ai-pause"), aiPaused ? "Resume" : "Pause");
    get("ai-pause").setAttribute("aria-pressed", String(aiPaused));
    get("ai-speed").value = config.speed;
    hintButton.hidden = config.mode === "ai";

    for (const [i, name] of ["blue", "red"].entries()) {
      const count = i === position.turn ? legal.length : engine.legalMoves(position, i).length;
      const team = get(name + "-player");
      team.classList.toggle("active", !won && i === position.turn);
      const role = config.mode === "local" ? (i === 0 ? "Moves up" : "Moves right") : config.mode === "ai" ? strengths[strengthFor(i)] + " AI" : (i === config.human ? "You" : "AI");
      setText(get(name + "-role"), role);
      const mobility = get(name + "-mobility");
      setText(mobility.firstElementChild, String(count));
      setText(mobility.lastElementChild, count === 1 ? "move" : "moves");
    }

    get("undo").disabled = !live() || !undoCount();
    hintButton.disabled = !canPlay() || won;
    const showingHint = currentHint?.position === position;
    if (showingHint) {
      setText(hintNote, currentHint.text);
      hintNote.hidden = false;
    } else if (activeSearch?.kind === "hint") {
      setText(hintNote, "Looking for a move…");
      hintNote.hidden = false;
    } else {
      hintNote.hidden = true;
    }
    hintButton.setAttribute("aria-pressed", String(showingHint));
  }

  function renderHistory() {
    setText(get("move-count"), countText(moves.length, "move"));
    // Custom positions may start with either colour.
    for (const [offset, id] of ["history-first-side", "history-second-side"].entries()) {
      const side = (positions[0].turn + offset) % 2;
      get(id).className = sideClass(side);
      setText(get(id), players[side]);
    }
    get("history-empty").hidden = moves.length > 0;
    get("history-table").hidden = moves.length === 0;
    get("first").disabled = cursor === 0;
    get("previous").disabled = cursor === 0;
    get("next").disabled = live();
    get("latest").disabled = live();

    if (renderedHistory !== moves) {
      const rows = document.createDocumentFragment();
      for (let i = 0; i < moves.length; i += 2) {
        const row = document.createElement("tr");
        const round = document.createElement("th");
        round.scope = "row";
        round.textContent = i / 2 + 1;
        row.append(round);
        for (let j = i; j < i + 2; j += 1) {
          const cell = document.createElement("td");
          if (j < moves.length) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "move-entry";
            button.dataset.ply = j + 1;
            button.textContent = moveText(moves[j]);
            button.setAttribute("aria-label", `Review move ${j + 1}, ${players[moves[j].side]}, ${moveText(moves[j])}`);
            cell.append(button);
          }
          row.append(cell);
        }
        rows.append(row);
      }
      moveList.replaceChildren(rows);
      renderedHistory = moves;
    }
    moveList.querySelector("[aria-current]")?.removeAttribute("aria-current");
    if (cursor === 0) {
      historyScroll.scrollTop = 0;
    } else {
      const active = moveList.querySelector(`[data-ply="${cursor}"]`);
      active.setAttribute("aria-current", "step");
      const scrollRect = historyScroll.getBoundingClientRect();
      const moveRect = active.getBoundingClientRect();
      if (moveRect.bottom > scrollRect.bottom - 3) {
        historyScroll.scrollTop += moveRect.bottom - scrollRect.bottom + 4;
      } else if (moveRect.top < scrollRect.top + 29) {
        historyScroll.scrollTop += moveRect.top - scrollRect.top - 29;
      }
    }
  }

  function renderChart() {
    if (!analysisPanel.open) return;
    const width = chart.clientWidth;
    const height = chart.clientHeight;
    const ctx = chart.getContext("2d");
    if (!width || !height || !ctx) return;
    const scale = Math.min(window.devicePixelRatio || 1, 3);
    const pixelWidth = Math.round(width * scale);
    const pixelHeight = Math.round(height * scale);
    if (chart.width !== pixelWidth || chart.height !== pixelHeight) {
      chart.width = pixelWidth;
      chart.height = pixelHeight;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const left = 61;
    const right = width - 12;
    const top = 13;
    const bottom = height - 42;
    const middle = (top + bottom) / 2;
    const maxMove = moves.length;
    const x = move => left + (right - left) * move / Math.max(1, maxMove);
    const palette = getComputedStyle(chart);
    const colors = ["--player-blue", "--player-red"].map(name => palette.getPropertyValue(name).trim());
    colors.push("#cad5e9");
    function segment(x1, y1, x2, y2, color) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    ctx.font = "13px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    const labels = [
      ["Blue", top, palette.getPropertyValue("--player-blue-text").trim()],
      ["Unclear", middle, colors[2]],
      ["Red", bottom, palette.getPropertyValue("--player-red-text").trim()]
    ];
    for (const [label, y, color] of labels) {
      ctx.fillStyle = color;
      ctx.fillText(label, left - 8, y);
      segment(left, y, right, y, "#465472");
    }
    segment(left, top, left, bottom, "#465472");
    ctx.textAlign = "center";
    ctx.fillStyle = colors[2];
    const ticks = new Set(Array.from({ length: 5 }, (_, i) => Math.round(maxMove * i / 4)));
    for (const move of ticks) ctx.fillText(String(move), x(move), bottom + 13);
    ctx.fillText("Move number", (left + right) / 2, bottom + 31);

    segment(x(cursor), top - 5, x(cursor), bottom + 4, "#8a9cbe");
    let previous;
    let count = 0;
    let selected = "calculating";
    for (const [move, position] of positions.entries()) {
      const result = evaluationCache.get(position);
      if (!result) {
        previous = null;
        continue;
      }
      count += 1;
      const blueScore = position.turn === 0 ? result.score : -result.score;
      const side = !result.exact && Math.abs(blueScore) < 10 ? 2 : Number(blueScore < 0);
      const point = { x: x(move), y: [top, bottom, middle][side], exact: result.exact };
      if (previous) {
        ctx.setLineDash(previous.exact && point.exact ? [] : [3, 4]);
        segment(previous.x, previous.y, point.x, point.y, "#b5c4e7");
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.arc(point.x, point.y, move === cursor ? 5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = point.exact ? colors[side] : "#1b2437";
      ctx.fill();
      if (!point.exact) {
        ctx.strokeStyle = colors[side];
        ctx.stroke();
      }
      if (move === cursor) {
        selected = side === 2 ? "unclear" : `${players[side]} ${point.exact ? "has a proven win" : "is estimated ahead"}`;
      }
      previous = point;
    }
    chart.setAttribute("aria-label", `Winning side by move number. ${count} of ${positions.length} positions evaluated. Move ${cursor}: ${selected}.`);
    const pending = count < positions.length ? ` Evaluated ${count} of ${positions.length} positions.` : "";
    setText(get("chart-detail"), "Filled points show proven results. Hollow points show estimates." + pending);
  }

  function renderAnalysis() {
    if (!analysisPanel.open) return;
    renderChart();
    const current = view();
    const result = evaluationCache.get(current);
    const verdict = get("analysis-verdict");
    const detail = get("analysis-detail");
    const track = get("eval-track");
    track.hidden = true;
    if (!result) {
      setText(verdict, "Calculating…");
      setText(detail, botTurn() ? "The bot is searching this position." : "");
      return;
    }
    const blueScore = current.turn === 0 ? result.score : -result.score;
    if (result.exact) {
      const winner = blueScore > 0 ? players[0] : players[1];
      setText(verdict, result.plies === 0 ? `${winner} wins` : `${winner} can force a win`);
      setText(detail, result.plies === 0 ? "Game over" : `Exact · ${countText(result.plies, "move")} with best play`);
      get("eval-blue").style.width = blueScore > 0 ? "100%" : "0%";
    } else {
      const advantage = Math.abs(blueScore) < 10 ? "No clear edge" : `${blueScore > 0 ? "Blue" : "Red"} has the edge`;
      setText(verdict, advantage);
      const description = result.depth ? `Estimate · ${countText(result.depth, "move")} of lookahead` : "Estimate · static position";
      setText(detail, description);
      get("eval-blue").style.width = `${50 + 43 * Math.tanh(blueScore / 110)}%`;
    }
    track.hidden = false;
  }

  function rememberEvaluation(position, result, quick = false) {
    const previous = evaluationCache.get(position);
    if (!previous || (!previous.exact && (result.exact || result.depth >= previous.depth))) {
      evaluationCache.set(position, { ...result, quick: quick && !result.exact });
    } else if (previous.quick && !quick) {
      evaluationCache.set(position, { ...previous, quick: false });
    }
  }

  // A winning move advantage is measured from the player who made the move.
  // After that move, the opponent is the side to move.
  function reviewSwing(before, after) {
    if (!before || !after) return null;
    const winBefore = before.score > (before.exact ? 0 : 10);
    const lossAfter = after.score > (after.exact ? 0 : 10);
    if (!winBefore || !lossAfter) return null;
    return before.exact && after.exact ? "Proven missed win" : "Estimated swing";
  }

  function renderReview() {
    const finished = gameFinished();
    reviewPanel.hidden = !finished;
    if (!finished || !reviewPanel.open) return;
    const checked = positions.filter(p => reviewChecked.has(p) || evaluationCache.get(p)?.exact).length;
    const rows = document.createDocumentFragment();
    let proven = 0;
    let estimated = 0;
    for (let i = 0; i < moves.length; i += 1) {
      const before = evaluationCache.get(positions[i]);
      const after = evaluationCache.get(positions[i + 1]);
      const swing = reviewSwing(before, after);
      if (!swing) continue;
      if (swing === "Proven missed win") proven += 1;
      else estimated += 1;
      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "review-button";
      button.dataset.review = String(i);
      const title = document.createElement("strong");
      title.textContent = `Move ${i + 1} · ${players[moves[i].side]} · ${moveText(moves[i])}`;
      const detail = document.createElement("span");
      const alternative = before.lane && before.lane !== moves[i].lane
        ? ` · Try ${moveText(engine.moveDetails(positions[i], before.lane))}` : "";
      detail.textContent = swing + alternative;
      button.append(title, detail);
      li.append(button);
      rows.append(li);
    }
    const summary = checked < positions.length
      ? `Analysed ${checked} of ${positions.length} positions.`
      : proven || estimated
        ? `${countText(proven, "proven missed win")} · ${countText(estimated, "estimated swing")}.`
        : "No winning-to-losing swings found within the search budget.";
    setText(get("review-progress"), summary + (estimated ? " Estimates are not proofs." : ""));
    get("review-list").replaceChildren(rows);
  }

  function update() {
    const current = view();
    const legal = engine.legalMoves(current);
    if (!legal.length && !evaluationCache.has(current)) {
      evaluationCache.set(current, { lane: null, score: -1, exact: true, plies: 0, depth: 0 });
    }
    renderBoard(current, legal);
    renderStatus(current, legal);
    renderHistory();
    renderAnalysis();
    renderReview();
    schedule();
  }

  function cancelAnimation() {
    get("board-well").querySelector(".confetti")?.remove();
    for (const [wrapper, animation] of movingPieces) {
      wrapper.classList.remove("moving");
      animation.cancel();
    }
    movingPieces.clear();
  }

  function celebrate() {
    // Short, deterministic sprays from both corners, clipped to the cabinet.
    const burst = document.createElement("div");
    burst.className = "confetti";
    burst.setAttribute("aria-hidden", "true");
    const width = board.clientWidth;
    const colors = ["#ffe459", "#79ebff", "#ff627b", "#ae92ff", "#71ffc5"];
    for (let i = 0; i < 36; i += 1) {
      const bit = document.createElement("i");
      bit.style.backgroundColor = colors[i % colors.length];
      burst.append(bit);
      bit.style.left = i % 2 ? "100%" : "0%";
      const x = (i % 2 ? -1 : 1) * width * (.12 + (i * 19) % 66 / 100);
      const y = -width * (.18 + (i * 17) % 58 / 100);
      bit.animate([
        { transform: "none", opacity: 1, easing: "ease-out" },
        { transform: `translate(${x * .7}px, ${y}px) rotate(215deg)`, opacity: 1, offset: .4, easing: "ease-in" },
        { transform: `translate(${x}px, ${width * .36}px) rotate(530deg)`, opacity: 0 }
      ], { duration: 680 + (i % 7) * 50, delay: (i % 4) * 34, fill: "both" });
    }
    get("board-well").append(burst);
    window.setTimeout(() => burst.remove(), 1100);
  }

  function animateMove(move, origin) {
    const won = turnBar.dataset.result === "true";
    const victory = won && (config.mode !== "solo" || move.side === config.human);
    if (won) sound(victory ? 280 : 215, victory ? 1340 : 55, .34);
    else sound(move.side === 0 ? 740 : 490, 120, .115);
    if (reducedMotion.matches || !turnToken.animate) return;
    if (victory) celebrate();
    slidePiece(origin, move.to, config.mode === "ai" && config.speed === "fast" ? 125 : 185);
    turnToken.animate([{ transform: "scale(.8) rotate(-8deg)" }, { transform: "scale(1.08)" },
      { transform: "none" }], { duration: 190, easing: "ease-out" });
  }

  function slidePiece(origin, to, duration) {
    const destination = cells[cellIndex(...to)];
    if (!origin || !destination.piece.animate || reducedMotion.matches) return;
    const rect = destination.piece.getBoundingClientRect();
    if (!rect.width) return;
    const dx = origin.left + origin.width / 2 - rect.left - rect.width / 2;
    const dy = origin.top + origin.height / 2 - rect.top - rect.height / 2;
    const wrapper = destination.button.parentElement;
    wrapper.classList.add("moving");
    const animation = destination.piece.animate([
      { transform: `translate(${dx}px, ${dy}px)`, easing: "cubic-bezier(.3,.05,.4,1)" },
      { transform: `translate(${-dx * .045}px, ${-dy * .045}px) scale(1.075)`, offset: .68 },
      { transform: "scale(.96)", offset: .86 },
      { transform: "none" }
    ], { duration });
    movingPieces.set(wrapper, animation);
    animation.onfinish = animation.oncancel = () => {
      if (movingPieces.get(wrapper) !== animation) return;
      wrapper.classList.remove("moving");
      movingPieces.delete(wrapper);
    };
  }

  function play(lane, focusDestination = false) {
    if (!live()) return;
    const current = view();
    let child = engine.advance(current, lane);
    if (!child) return;
    // Pondering uses the same options as a real bot turn. Keep the worker
    // and its position object so the completion guard still checks identity.
    if (activeSearch?.kind === "ponder" && activeSearch.root === current &&
        ponderKey(activeSearch.position) === ponderKey(child)) {
      activeSearch.kind = "bot";
      child = activeSearch.position;
    } else {
      cancelWork();
    }
    // An immediate solo reply can slide alongside the human piece.
    if (config.mode !== "solo" || !botTurn()) cancelAnimation();
    const move = engine.moveDetails(current, lane);
    const origin = cells[cellIndex(...move.from)]?.piece.getBoundingClientRect();
    moves = [...moves, move];
    positions.push(child);
    cursor = moves.length;
    currentHint = null;
    boardFeedback = "";
    if (focusDestination) keyboardIndex = cellIndex(...move.to);
    recordExpertFinish(child);
    if (!engine.legalMoves(child).length) reviewPanel.open = true;
    persist();
    update();
    animateMove(move, origin);
    if (focusDestination) cells[keyboardIndex].button.focus({ preventScroll: true });
  }

  function seek(index) {
    if (!Number.isInteger(index) || index < 0 || index > moves.length || cursor === index) return;
    cancelWork();
    cancelAnimation();
    // Only animate adjacent positions. A jump may involve several pieces.
    const step = Math.abs(index - cursor) === 1 ? moves[Math.min(index, cursor)] : null;
    const forward = index > cursor;
    const origin = step && cells[cellIndex(...(forward ? step.from : step.to))].piece.getBoundingClientRect();
    cursor = index;
    currentHint = null;
    boardFeedback = "";
    update();
    if (step) slidePiece(origin, forward ? step.to : step.from, 145);
  }

  function undoCount() {
    if (config.mode !== "solo") return Number(moves.length > 0);
    for (let i = moves.length - 1; i >= 0; i -= 1) {
      if (moves[i].side === config.human) return moves.length - i;
    }
    return 0;
  }

  function undo() {
    const count = undoCount();
    if (!live() || !count) return;
    cancelWork();
    cancelAnimation();
    if (config.mode === "ai") aiPaused = true;
    moves = moves.slice(0, -count);
    for (const position of positions.slice(-count)) {
      evaluationCache.delete(position);
      reviewChecked.delete(position);
    }
    positions = positions.slice(0, -count);
    cursor = moves.length;
    currentHint = null;
    boardFeedback = "";
    persist();
    update();
  }

  function release(job) {
    if (job.timer) window.clearTimeout(job.timer);
    if (job.fallbackTimer) window.clearTimeout(job.fallbackTimer);
    if (job.worker) {
      job.worker.terminate();
      job.worker = null;
    }
    if (job.url) {
      URL.revokeObjectURL(job.url);
      job.url = null;
    }
  }

  function cancelWork() {
    if (botTimer) {
      window.clearTimeout(botTimer);
      botTimer = 0;
    }
    if (activeSearch) {
      release(activeSearch);
      activeSearch = null;
    }
  }

  function searchOptions(kind, current) {
    const exactBudget = current.n === engine.EXACT_SIZE ? 1650 : 1150;
    if (kind === "history") return { solve: current.n <= 5, depth: 12, budget: 90 };
    if (kind === "review") return { solve: true, depth: 14, budget: current.n <= 5 ? 200 : current.n === 6 ? 500 : 300 };
    if (kind !== "bot" && kind !== "ponder") return { solve: true, budget: exactBudget };
    const strength = strengthFor(current.turn);
    if (strength === "casual") return { depth: 2, variety: 54, budget: 75 };
    if (strength === "standard") return { solve: current.n <= 5, depth: 9, budget: 280 };
    return { solve: true, budget: exactBudget };
  }

  function startSearch(kind, current = view()) {
    const options = searchOptions(kind, current);
    // Hint can reuse analysis, including a past position after Undo.
    options.allBest = kind !== "bot" && kind !== "ponder";
    cancelWork();
    const job = { kind, position: current, root: view(), worker: null, url: null, timer: 0, fallbackTimer: 0 };
    activeSearch = job;
    function finish(result) {
      const kind = job.kind;
      if (activeSearch !== job) return;
      // Keep one warm worker only after a completed request. Interrupted
      // searches are still terminated so their answers cannot arrive late.
      if (job.worker && !document.hidden) {
        job.worker.onmessage = job.worker.onerror = null;
        idleWorker = job.worker;
        job.worker = null;
      }
      release(job);
      activeSearch = null;
      if (modalOpen()) return;
      if (kind === "ponder") {
        if (!live() || botTurn() || job.root !== view()) return;
      } else if (kind === "history" || kind === "review") {
        if (!positions.includes(current)) return;
      } else if (current !== view()) return;
      const movesHere = engine.legalMoves(current);
      if (!Number.isFinite(result.score) || (movesHere.length && !movesHere.includes(result.lane))) {
        result = { lane: movesHere[0] ?? null, score: 0, exact: false, plies: null, depth: 0 };
      }
      if (kind === "bot") {
        if (result.exact) rememberEvaluation(current, result);
        if (botTurn() && !(config.mode === "ai" && aiPaused) && result.lane) play(result.lane);
      } else if (kind === "ponder") {
        if (ponderCache.size >= 128) ponderCache.delete(ponderCache.keys().next().value);
        ponderCache.set(ponderKey(current), result);
        schedule();
      } else if (kind === "history" || kind === "review") {
        rememberEvaluation(current, result, true);
        if (kind === "review") reviewChecked.add(current);
        renderAnalysis();
        renderReview();
        schedule();
      } else {
        rememberEvaluation(current, result);
        if (kind === "hint") showHint(current, evaluationCache.get(current));
        else update();
      }
    }

    function fallback() {
      if (activeSearch !== job) return;
      release(job);
      if (job.kind === "ponder" || job.kind === "ponderHint") {
        // Never run speculative work on the main thread.
        workerUnavailable = true;
        activeSearch = null;
        schedule();
        return;
      }
      job.fallbackTimer = window.setTimeout(() => {
        if (activeSearch !== job) return;
        try {
          finish(engine.pick(current, { ...options, budget: 65, depth: Math.min(options.depth ?? 7, 7) }));
        } catch {
          finish({ lane: engine.legalMoves(current)[0], score: 0, exact: false, plies: null, depth: 0 });
        }
      }, 0);
    }

    try {
      if (idleWorker) {
        job.worker = idleWorker;
        idleWorker = null;
      } else if (scriptURL && !fileMode) {
        job.worker = new Worker(new URL("engine.js", scriptURL));
      } else {
        job.url = URL.createObjectURL(new Blob([engine.workerSource()], { type: "text/javascript" }));
        job.worker = new Worker(job.url);
      }
      job.worker.onmessage = event => {
        if (event.data?.result) finish(event.data.result);
        else fallback();
      };
      job.worker.onerror = event => {
        event.preventDefault();
        fallback();
      };
      job.worker.postMessage({ position: current, options });
      job.timer = window.setTimeout(fallback, options.budget + 1400);
    } catch {
      fallback();
    }
  }

  function nextPonderPosition(current) {
    const lanes = engine.legalMoves(current);
    const preferred = evaluationCache.get(current)?.lane;
    if (lanes.includes(preferred)) {
      lanes.splice(lanes.indexOf(preferred), 1);
      lanes.unshift(preferred);
    }
    for (const lane of lanes) {
      const child = engine.advance(current, lane);
      if (engine.legalMoves(child).length && !ponderCache.has(ponderKey(child))) return child;
    }
    return null;
  }

  function schedule() {
    if (modalOpen() || activeSearch || botTimer || document.hidden) return;
    const current = view();
    const hasMove = engine.legalMoves(current).length > 0;
    if (hasMove && botTurn() && !(config.mode === "ai" && aiPaused)) {
      const key = config.mode === "solo" ? ponderKey(current) : null;
      const cached = key && ponderCache.get(key);
      // Yield to finish rendering the human move, without artificial think time.
      const delay = config.mode === "ai" ? speeds[config.speed] : 0;
      botTimer = window.setTimeout(() => {
        botTimer = 0;
        if (modalOpen() || document.hidden || !botTurn() || (config.mode === "ai" && aiPaused)) return;
        if (current !== view()) return;
        if (cached?.lane && engine.legalMoves(current).includes(cached.lane)) {
          // Casual samples a fresh reply if the player undoes and tries again.
          if (config.strength === "casual") ponderCache.delete(key);
          if (cached.exact) rememberEvaluation(current, cached);
          play(cached.lane);
        } else {
          startSearch("bot");
        }
      }, delay);
      return;
    }
    const result = evaluationCache.get(current);
    if (analysisPanel.open && hasMove && (!result || result.quick)) {
      startSearch("analysis");
      return;
    }
    if (reviewPanel.open && gameFinished()) {
      const missing = positions.find(p => !reviewChecked.has(p) && !evaluationCache.get(p)?.exact);
      if (missing) {
        startSearch("review", missing);
        return;
      }
    }
    // Give every possible bot reply priority, then use the same worker
    // to prepare a full hint without revealing it until requested.
    if (!workerUnavailable && config.mode === "solo" && hasMove && canPlay()) {
      const child = nextPonderPosition(current);
      if (child) {
        startSearch("ponder", child);
        return;
      }
      if (!result || result.quick) {
        startSearch("ponderHint");
        return;
      }
    }
    if (analysisPanel.open) {
      const missing = positions.find(position => !evaluationCache.has(position));
      if (missing) startSearch("history", missing);
    }
  }

  function showHint(position, result) {
    const lanes = result.bestLanes ?? [result.lane];
    const choices = lanes.map(lane => engine.moveDetails(position, lane));
    const squares = new Map();
    for (const { from, to } of choices) {
      squares.set(cellIndex(...from), "hint-from");
      squares.set(cellIndex(...to), "hint-to");
    }
    const label = result.exact
      ? (result.score > 0 ? "Fastest win" : "Longest defense")
      : "Suggested move";
    const list = new Intl.ListFormat("en", { type: "disjunction" }).format(choices.map(moveText));
    currentHint = { position, squares, text: `${label} · ${list}` };
    update();
  }

  function askHint() {
    if (!canPlay() || !engine.legalMoves(view()).length) return;
    if (currentHint?.position === view()) {
      currentHint = null;
      update();
      return;
    }
    if (activeSearch?.kind === "hint") return;
    const cached = evaluationCache.get(view());
    if (cached?.lane && !cached.quick) {
      showHint(view(), cached);
      return;
    }
    // These searches already use the full hint budget and collect all best moves.
    if (activeSearch?.position === view() && ["ponderHint", "analysis"].includes(activeSearch.kind)) {
      activeSearch.kind = "hint";
    } else {
      startSearch("hint");
    }
    renderStatus(view(), engine.legalMoves(view()));
  }

  function clearCue() {
    for (const button of cueCells) button.classList.remove("cue");
    cueCells = [];
  }

  function showCue(index) {
    clearCue();
    const lane = cells[index]?.lane;
    if (!lane || !canPlay()) return;
    const move = engine.moveDetails(view(), lane);
    const edge = move.side === 0
      ? document.querySelector(".blue-edge").children[lane]
      : document.querySelector(".red-edge").children[config.n - 1 - lane];
    cueCells = [cells[cellIndex(...move.from)].button, cells[cellIndex(...move.to)].button, edge];
    for (const button of cueCells) button.classList.add("cue");
  }

  function cellButton(element) {
    return element instanceof Element ? element.closest(".cell") : null;
  }

  function focusIndex(index) {
    const previous = cells[keyboardIndex];
    if (previous) previous.button.tabIndex = -1;
    keyboardIndex = index;
    cells[index].button.tabIndex = 0;
  }

  board.addEventListener("click", event => {
    const button = cellButton(event.target);
    if (!button || !canPlay()) return;
    const cell = cells[Number(button.dataset.index)];
    if (cell.lane) {
      play(cell.lane, event.detail === 0);
    } else if (cell.occupant?.side === view().turn) {
      const { lane, distance } = cell.occupant;
      sound(140, 60, .105);
      if (!reducedMotion.matches) {
        cell.piece.animate?.([{ transform: "none" }, { transform: "translateX(-7%)" },
          { transform: "translateX(7%)" }, { transform: "none" }], { duration: 145 });
      }
      boardFeedback = distance === config.n - 1
        ? "A piece at the far edge stays there."
        : `The piece is blocked at ${coordinate(engine.moveDetails(view(), lane).to)}.`;
      renderStatus(view(), engine.legalMoves(view()));
    }
  });

  board.addEventListener("pointerover", event => {
    const button = cellButton(event.target);
    if (button && event.pointerType !== "touch") showCue(Number(button.dataset.index));
  });
  board.addEventListener("pointerleave", clearCue);
  board.addEventListener("focusin", event => {
    const button = cellButton(event.target);
    if (!button) return;
    focusIndex(Number(button.dataset.index));
    if (button.matches(":focus-visible")) showCue(keyboardIndex);
  });
  board.addEventListener("focusout", event => {
    if (!board.contains(event.relatedTarget)) clearCue();
  });
  board.addEventListener("keydown", event => {
    const offsets = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const delta = offsets[event.key];
    if (!delta) return;
    const button = cellButton(event.target);
    if (!button) return;
    event.preventDefault();
    const cell = cells[Number(button.dataset.index)];
    const x = Math.min(config.n - 1, Math.max(0, cell.x + delta[0]));
    const y = Math.min(config.n - 1, Math.max(0, cell.y + delta[1]));
    cells[cellIndex(x, y)].button.focus({ preventScroll: true });
  });

  function renderEditor(focus = null) {
    const { n, blue, red, turn } = editorPosition;
    editorBoard.style.setProperty("--editor-n", n);
    get("editor-turn").value = String(turn);
    const occupied = new Map();
    const key = (x, y) => y * n + x;
    for (let lane = 1; lane < n; lane += 1) {
      occupied.set(key(lane, blue[lane]), { side: 0, lane, distance: blue[lane] });
      occupied.set(key(red[lane], lane), { side: 1, lane, distance: red[lane] });
    }
    const fragment = document.createDocumentFragment();
    let focusButton;
    for (let y = n - 1; y >= 0; y -= 1) {
      for (let x = 0; x < n; x += 1) {
        const occupant = occupied.get(key(x, y));
        const selected = occupant && editorSelected?.side === occupant.side && editorSelected?.lane === occupant.lane;
        const target = editorSelected && !occupant && (editorSelected.side === 0 ? x : y) === editorSelected.lane;
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = ["cell", "editor-cell", (x + y) % 2 ? "alt" : "",
          y === n - 1 ? "top-edge" : "", x === n - 1 ? "right-edge" : "",
          x === 0 && y === 0 ? "corner" : "", selected ? "editor-selected" : "",
          target ? "editor-target" : ""].filter(Boolean).join(" ");
        cell.dataset.x = x;
        cell.dataset.y = y;
        cell.setAttribute("aria-label", coordinate([x, y]) + (occupant ? `, ${players[occupant.side]} piece` : ", empty") + (target ? ", valid destination" : ""));
        if (occupant) {
          cell.setAttribute("aria-pressed", String(Boolean(selected)));
          cell.append(makePiece(`piece ${sideClass(occupant.side)}${occupant.distance === n - 1 ? " finished" : ""}`));
        }
        if (focus && x === focus[0] && y === focus[1]) focusButton = cell;
        fragment.append(cell);
      }
    }
    editorBoard.replaceChildren(fragment);
    focusButton?.focus({ preventScroll: true });
  }

  function editorPick(x, y) {
    const { n, blue, red } = editorPosition;
    if (x < 0 || x >= n || y < 0 || y >= n) return;
    const feedback = get("editor-feedback");
    const side = x > 0 && blue[x] === y ? 0 : y > 0 && red[y] === x ? 1 : null;
    if (side !== null) {
      editorSelected = { side, lane: side === 0 ? x : y };
      setText(feedback, `Select an empty square in ${players[side]}’s ${side === 0 ? "column" : "row"}.`);
    } else if (editorSelected && (editorSelected.side === 0 ? x : y) === editorSelected.lane) {
      const next = { ...editorPosition, blue: blue.slice(), red: red.slice() };
      (editorSelected.side === 0 ? next.blue : next.red)[editorSelected.lane] = editorSelected.side === 0 ? y : x;
      if (!engine.validPosition(next)) return;
      editorPosition = next;
      editorSelected = null;
      setText(feedback, "Piece moved. Select another piece or start from this position.");
    } else {
      setText(feedback, editorSelected ? "Choose an empty square in the selected piece’s lane." : "Select a piece first.");
    }
    renderEditor([x, y]);
  }

  function openEditor() {
    cancelWork();
    cancelAnimation();
    const current = view();
    editorPosition = { ...current, blue: current.blue.slice(), red: current.red.slice() };
    editorSelected = null;
    setText(get("editor-feedback"), "Select a piece to move it.");
    renderEditor();
    editorDialog.showModal();
  }

  function applyEditor(analyse) {
    const history = engine.loadHistory(editorPosition.n, [], editorPosition);
    if (!history) return;
    const settings = { ...config, mode: analyse ? "local" : config.mode };
    editorDialog.close();
    boardFeedback = "";
    if (analyse) analysisPanel.open = true;
    loadMatch(settings, history, true);
  }

  get("open-editor").addEventListener("click", openEditor);
  get("editor-close").addEventListener("click", () => editorDialog.close());
  editorDialog.addEventListener("close", update);
  editorBoard.addEventListener("click", event => {
    const button = event.target.closest(".editor-cell");
    if (button) editorPick(Number(button.dataset.x), Number(button.dataset.y));
  });
  editorBoard.addEventListener("keydown", event => {
    const delta = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
    const button = event.target.closest(".editor-cell");
    if (!delta || !button) return;
    event.preventDefault();
    const x = Number(button.dataset.x) + delta[0];
    const y = Number(button.dataset.y) + delta[1];
    editorBoard.querySelector(`[data-x="${x}"][data-y="${y}"]`)?.focus();
  });
  get("editor-turn").addEventListener("change", event => {
    editorPosition = { ...editorPosition, turn: Number(event.target.value) };
  });
  get("editor-reset").addEventListener("click", () => {
    editorPosition = engine.initial(editorPosition.n);
    editorSelected = null;
    setText(get("editor-feedback"), "Position reset. Select a piece to edit it.");
    renderEditor();
  });
  get("editor-play").addEventListener("click", () => applyEditor(false));
  get("editor-analyse").addEventListener("click", () => applyEditor(true));

  const field = name => settingsForm.elements.namedItem(name);
  function renderSetup() {
    const data = new FormData(settingsForm);
    const solo = data.get("mode") === "solo";
    get("side-setting").hidden = !solo;
    get("side-help").hidden = !solo;
    get("strength-setting").hidden = !solo;
    get("strength-help").hidden = !solo;
    get("ai-setup").hidden = data.get("mode") !== "ai";
    const recommended = openingWinner[Number(data.get("size"))];
    setText(get("side-help"), recommended === undefined
      ? "Auto selects Blue. The perfect-play winner is unknown at this size."
      : `Auto selects ${players[recommended]}, who can force a win from the start.`);
    const helps = {
      casual: "Looks a couple of moves ahead and allows some variety.",
      standard: "Tries to solve boards up to 5 × 5 and looks ahead up to nine moves on larger boards.",
      expert: `Tries to solve boards up to ${engine.EXACT_SIZE} × ${engine.EXACT_SIZE} exactly and searches larger boards within a time limit.`
    };
    setText(get("strength-help"), helps[data.get("strength")]);
  }

  get("new-game").addEventListener("click", () => {
    cancelWork();
    field("mode").value = config.mode;
    field("size").value = String(config.n);
    field("side").value = config.sideChoice;
    field("strength").value = config.strength;
    field("aiBlue").value = config.aiBlue;
    field("aiRed").value = config.aiRed;
    field("speed").value = config.speed;
    renderSetup();
    settingsPanel.showModal();
    field("size").focus();
  });
  get("open-rules").addEventListener("click", () => {
    cancelWork();
    rulesDialog.showModal();
  });
  for (const button of rulesDialog.querySelectorAll("[data-close]")) {
    button.addEventListener("click", () => rulesDialog.close());
  }
  rulesDialog.addEventListener("close", update);
  for (const button of settingsPanel.querySelectorAll("[data-close-setup]")) {
    button.addEventListener("click", () => settingsPanel.close());
  }
  settingsPanel.addEventListener("close", update);
  settingsForm.addEventListener("change", renderSetup);
  settingsForm.addEventListener("submit", event => {
    event.preventDefault();
    const data = new FormData(settingsForm);
    const settings = validSettings({
      n: data.get("size"), mode: data.get("mode"),
      sideChoice: data.get("side"), strength: data.get("strength"),
      aiBlue: data.get("aiBlue"), aiRed: data.get("aiRed"), speed: data.get("speed")
    });
    settingsPanel.close();
    loadMatch(settings, null);
    get("new-game").focus({ preventScroll: true });
  });
  get("rematch").addEventListener("click", () => {
    const history = engine.loadHistory(config.n, [], positions[0]);
    loadMatch(config, history, customStart);
    get("new-game").focus({ preventScroll: true });
  });
  get("ai-pause").addEventListener("click", () => {
    if (config.mode !== "ai" || !live() || gameFinished()) return;
    cancelWork();
    aiPaused = !aiPaused;
    update();
  });
  get("ai-speed").addEventListener("change", event => {
    if (!Object.prototype.hasOwnProperty.call(speeds, event.target.value)) return;
    config = { ...config, speed: event.target.value };
    persist();
    if (botTimer) cancelWork();
    schedule();
  });
  get("undo").addEventListener("click", undo);
  hintButton.addEventListener("click", askHint);
  get("first").addEventListener("click", () => seek(0));
  get("previous").addEventListener("click", () => seek(cursor - 1));
  get("next").addEventListener("click", () => seek(cursor + 1));
  get("latest").addEventListener("click", () => seek(moves.length));
  moveList.addEventListener("click", event => {
    const button = event.target.closest("[data-ply]");
    if (button) seek(Number(button.dataset.ply));
  });
  analysisPanel.addEventListener("toggle", () => {
    if ((!analysisPanel.open && ["analysis", "history"].includes(activeSearch?.kind)) ||
        (analysisPanel.open && activeSearch?.kind === "ponder")) cancelWork();
    renderAnalysis();
    schedule();
  });
  reviewPanel.addEventListener("toggle", () => {
    if (!reviewPanel.open && activeSearch?.kind === "review") cancelWork();
    renderReview();
    schedule();
  });
  get("review-list").addEventListener("click", event => {
    const button = event.target.closest("[data-review]");
    if (!button) return;
    const index = Number(button.dataset.review);
    if (!Number.isInteger(index) || index < 0 || index >= moves.length) return;
    seek(index);
    const result = evaluationCache.get(view());
    if (result?.lane) showHint(view(), result);
    get("board-well").scrollIntoView({ block: "nearest", behavior: "auto" });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && idleWorker) {
      idleWorker.terminate();
      idleWorker = null;
    }
    if (document.hidden && (botTimer || ["bot", "ponder", "ponderHint", "history", "review"].includes(activeSearch?.kind))) cancelWork();
    else if (!document.hidden) schedule();
  });

  if (typeof ResizeObserver === "function") new ResizeObserver(renderChart).observe(chart);
  const startingMatch = readSaved();
  renderRecords();
  loadMatch(startingMatch.settings, startingMatch.game, startingMatch.custom, startingMatch.settings.mode === "ai");
})();
