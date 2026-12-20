(() => {
  "use strict";

  const engine = window.CrossingEngine;
  const scriptURL = document.currentScript.src;
  const players = ["Alice", "Bob"];
  const strengths = { casual: "Casual", standard: "Standard", expert: "Expert" };
  const MIN_SIZE = 3;
  // Opening winners from the puzzle's verified sizes. Size 9 is open.
  const openingWinner = { 3: 1, 4: 0, 5: 1, 6: 0, 7: 1, 8: 0 };
  const defaultSettings = { n: 5, mode: "solo", sideChoice: "auto", human: 1, strength: "standard" };
  const storageKey = "crossing-lanes:match:v1";
  const recordsKey = "crossing-lanes:expert-records:v1";
  const get = id => document.getElementById(id);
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

  const view = () => positions[cursor];
  const live = () => cursor === moves.length;
  const modalOpen = () => !settingsPanel.hidden || rulesDialog.open;
  const botTurn = () => live() && config.mode === "solo" && view().turn !== config.human;
  const canPlay = () => live() && !botTurn() && !modalOpen();
  const fileMode = location.protocol === "file:";
  const coordinate = ([x, y]) => String.fromCharCode(97 + x) + (y + 1);
  const moveText = move => coordinate(move.from) + "–" + coordinate(move.to);
  const sideClass = side => side === 0 ? "alice" : "bob";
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
      mode: raw?.mode === "local" ? "local" : "solo",
      sideChoice,
      human: sideChoice === "auto" ? openingWinner[n] ?? 0 : Number(sideChoice),
      strength: Object.prototype.hasOwnProperty.call(strengths, raw?.strength) ? raw.strength : defaultSettings.strength
    };
  }

  function readRecords() {
    try {
      const saved = JSON.parse(localStorage.getItem(recordsKey) || "{}");
      return Object.fromEntries(Object.entries(saved).filter(([key, entry]) => {
        if (!/^[3-9]:[01]$/.test(key)) return false;
        const n = Number(key[0]);
        return Number.isInteger(entry?.moves) && entry.moves > 0 && entry.moves <= 2 * (n - 1) ** 2
          && typeof entry.won === "boolean";
      }));
    } catch {
      return {};
    }
  }

  function renderRecords() {
    const content = document.createDocumentFragment();
    for (const [key, record] of Object.entries(expertRecords).sort(([a], [b]) => a.localeCompare(b))) {
      const [n, side] = key.split(":").map(Number);
      const row = document.createElement("tr");
      for (const value of [`${n} × ${n}`, players[side], record.moves, record.won ? "Win" : "Loss"]) {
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
    if (config.mode !== "solo" || config.strength !== "expert" || engine.legalMoves(position).length) return;
    const key = `${config.n}:${config.human}`;
    const value = { moves: moves.length, won: position.turn !== config.human };
    const best = expertRecords[key];
    if (best && (best.moves > value.moves || (best.moves === value.moves && (best.won || !value.won)))) return;
    expertRecords[key] = value;
    try {
      localStorage.setItem(recordsKey, JSON.stringify(expertRecords));
    } catch {
      // Keep the records for this session if storage is unavailable.
    }
    renderRecords();
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ settings: config, lanes: moves.map(move => move.lane) }));
    } catch {
      // The whole match remains playable with storage disabled.
    }
  }

  function readSaved() {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) || "null");
      const settings = validSettings(raw?.settings, Boolean(raw?.lanes?.length));
      const game = raw?.settings?.n === settings.n ? engine.loadHistory(settings.n, raw.lanes) : null;
      return { settings, game };
    } catch {
      return { settings: { ...defaultSettings }, game: null };
    }
  }

  function loadMatch(settings, history) {
    cancelWork();
    config = settings;
    const game = history ?? engine.loadHistory(config.n, []);
    positions = game.positions;
    moves = game.moves;
    cursor = moves.length;
    evaluationCache = new Map();
    currentHint = null;
    boardFeedback = "";
    persist();
    update();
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
    cueCells = [];
    const occupied = Array(n * n).fill(null);
    for (let lane = 1; lane < n; lane += 1) {
      occupied[cellIndex(lane, position.alice[lane])] = { side: 0, lane, distance: position.alice[lane] };
      occupied[cellIndex(position.bob[lane], lane)] = { side: 1, lane, distance: position.bob[lane] };
    }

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
    const lastFrom = last ? cellIndex(...last.from) : -1;
    const lastTo = last ? cellIndex(...last.to) : -1;
    const advice = currentHint?.position === position && currentHint?.result.lane
      ? engine.moveDetails(position, currentHint.result.lane) : null;
    const hintFrom = advice ? cellIndex(...advice.from) : -1;
    const hintTo = advice ? cellIndex(...advice.to) : -1;

    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      const { button, piece, x, y, tileClass } = cell;
      const occupant = occupied[i];
      const origin = starts.get(i);
      const target = destinations.get(i);
      const finished = occupant?.distance === n - 1;
      const suffix = [];
      if (origin) suffix.push("origin");
      if (target) suffix.push("target");
      if (i === lastFrom) suffix.push("last-from");
      if (i === lastTo) suffix.push("last-to");
      if (i === hintFrom) suffix.push("hint-from");
      if (i === hintTo) suffix.push("hint-to");
      button.className = suffix.length ? tileClass + " " + suffix.join(" ") : tileClass;
      cell.lane = origin || target || 0;
      cell.occupant = occupant;
      button.dataset.side = occupant?.side ?? position.turn;
      button.setAttribute("aria-disabled", cell.lane ? "false" : "true");
      button.tabIndex = i === keyboardIndex ? 0 : -1;
      piece.hidden = !occupant;
      if (occupant) piece.className = `piece ${sideClass(occupant.side)}${finished ? " finished" : ""}`;
      const label = [coordinate([x, y])];
      if (occupant) label.push(`${players[occupant.side]} piece${finished ? " at its edge" : ""}`);
      if (!occupant && !target) label.push("empty");
      if (origin) label.push("can move");
      if (target) label.push(`destination for ${players[position.turn]}`);
      if (i === lastTo) label.push("last move");
      if (i === hintFrom || i === hintTo) label.push("hint");
      button.setAttribute("aria-label", label.join(", "));
    }
  }

  function renderStatus(position, legal) {
    const won = legal.length === 0;
    const side = won ? 1 - position.turn : position.turn;
    turnBar.dataset.side = side;
    turnBar.dataset.result = String(won && live());
    turnToken.className = "turn-token " + sideClass(side);
    let title;
    let description;
    if (!live()) {
      title = cursor === 0 ? "Starting position" : `Reviewing move ${cursor}`;
      description = won ? `${players[side]} won here.` : `${players[position.turn]} to move. Select Live to return.`;
    } else if (won) {
      title = `${players[side]} wins`;
      description = `${players[position.turn]} is out of legal moves after ${countText(moves.length, "move")}.`;
    } else if (botTurn()) {
      title = `${players[side]} is thinking…`;
      description = `The bot plays ${players[side]}.`;
    } else {
      title = config.mode === "solo" ? `Your turn as ${players[side]}` : `${players[side]} to move`;
      const direction = side === 0 ? "up" : "right";
      description = boardFeedback || `Choose a piece or its target to move ${direction}.`;
    }
    setText(turnTitle, title);
    setText(turnDescription, description);
    setText(get("match-mode"), config.mode === "local" ? "Two players" : `Solo · ${strengths[config.strength]}`);

    for (const [i, name] of ["alice", "bob"].entries()) {
      const count = i === position.turn ? legal.length : engine.legalMoves(position, i).length;
      const team = get(name + "-player");
      team.classList.toggle("active", !won && i === position.turn);
      const role = config.mode === "local" ? (i === 0 ? "Moves up" : "Moves right") : (i === config.human ? "You" : "Bot");
      setText(get(name + "-role"), role);
      setText(get(name + "-mobility"), countText(count, "legal move"));
    }

    get("undo").disabled = !live() || !undoCount();
    hintButton.disabled = !canPlay() || won;
    const namedHint = currentHint?.position === position ? currentHint.result : null;
    if (namedHint?.lane) {
      const info = engine.moveDetails(position, namedHint.lane);
      const label = namedHint.exact
        ? (namedHint.score > 0 ? "Forced win" : "Longest defense")
        : "Suggested move";
      setText(hintNote, `${label}: ${moveText(info)}.`);
      hintNote.hidden = false;
    } else if (activeSearch?.kind === "hint") {
      setText(hintNote, "Looking for a move…");
      hintNote.hidden = false;
    } else {
      hintNote.hidden = true;
    }
    hintButton.setAttribute("aria-pressed", String(Boolean(namedHint?.lane)));
  }

  function renderHistory() {
    setText(get("move-count"), countText(moves.length, "move"));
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
    const colors = ["--alice", "--bob"].map(name => palette.getPropertyValue(name).trim());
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
      ["Alice", top, palette.getPropertyValue("--player-blue-text").trim()],
      ["Unclear", middle, colors[2]],
      ["Bob", bottom, palette.getPropertyValue("--player-red-text").trim()]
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
      const aliceScore = position.turn === 0 ? result.score : -result.score;
      const side = !result.exact && Math.abs(aliceScore) < 10 ? 2 : Number(aliceScore < 0);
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
    setText(get("chart-detail"), "Filled point: proven. Hollow point: estimated." + pending);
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
    const aliceScore = current.turn === 0 ? result.score : -result.score;
    if (result.exact) {
      const winner = aliceScore > 0 ? players[0] : players[1];
      setText(verdict, result.plies === 0 ? `${winner} wins` : `${winner} can force a win`);
      setText(detail, result.plies === 0 ? "Game over" : `Exact · ${countText(result.plies, "move")} with best play`);
      get("eval-alice").style.width = aliceScore > 0 ? "100%" : "0%";
    } else {
      const advantage = Math.abs(aliceScore) < 10 ? "No clear edge" : `${aliceScore > 0 ? "Alice" : "Bob"} has the edge`;
      setText(verdict, advantage);
      const description = result.depth ? `Estimate · ${countText(result.depth, "move")} of lookahead` : "Estimate · static position";
      setText(detail, description);
      get("eval-alice").style.width = `${50 + 43 * Math.tanh(aliceScore / 110)}%`;
    }
    track.hidden = false;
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
    schedule();
  }

  function play(lane, focusDestination = false) {
    if (!live()) return;
    const current = view();
    const child = engine.advance(current, lane);
    if (!child) return;
    cancelWork();
    const move = engine.moveDetails(current, lane);
    moves = [...moves, move];
    positions.push(child);
    cursor = moves.length;
    currentHint = null;
    boardFeedback = "";
    if (focusDestination) keyboardIndex = cellIndex(...move.to);
    recordExpertFinish(child);
    persist();
    update();
    if (focusDestination) cells[keyboardIndex].button.focus({ preventScroll: true });
  }

  function seek(index) {
    if (!Number.isInteger(index) || index < 0 || index > moves.length || cursor === index) return;
    cancelWork();
    cursor = index;
    currentHint = null;
    boardFeedback = "";
    update();
  }

  function undoCount() {
    if (config.mode === "local") return Number(moves.length > 0);
    for (let i = moves.length - 1; i >= 0; i -= 1) {
      if (moves[i].side === config.human) return moves.length - i;
    }
    return 0;
  }

  function undo() {
    const count = undoCount();
    if (!live() || !count) return;
    cancelWork();
    moves = moves.slice(0, -count);
    for (const position of positions.slice(-count)) evaluationCache.delete(position);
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

  function searchOptions(kind) {
    const exactBudget = view().n === engine.EXACT_SIZE ? 1900 : 1250;
    if (kind === "history") return { solve: view().n <= 5, depth: 12, budget: 90 };
    if (kind !== "bot") return { solve: true, budget: exactBudget };
    if (config.strength === "casual") return { depth: 2, variety: 54, budget: 90 };
    if (config.strength === "standard") return { depth: 9, budget: 350 };
    return { solve: true, budget: exactBudget };
  }

  function startSearch(kind, current = view()) {
    const options = searchOptions(kind);
    cancelWork();
    const job = { kind, position: current, worker: null, url: null, timer: 0, fallbackTimer: 0 };
    activeSearch = job;
    function finish(result) {
      if (activeSearch !== job) return;
      release(job);
      activeSearch = null;
      if (modalOpen() || (kind === "history" ? !positions.includes(current) : current !== view())) return;
      const movesHere = engine.legalMoves(current);
      if (movesHere.length && !movesHere.includes(result.lane)) {
        result = { lane: movesHere[0], score: 0, exact: false, plies: null, depth: 0 };
      }
      if (kind === "bot") {
        if (result.exact) evaluationCache.set(current, result);
        if (botTurn() && result.lane) play(result.lane);
      } else if (kind === "history") {
        evaluationCache.set(current, { ...result, quick: !result.exact });
        renderChart();
        schedule();
      } else {
        evaluationCache.set(current, result);
        if (kind === "hint") currentHint = { position: current, result };
        update();
      }
    }
    function fallback() {
      if (activeSearch !== job) return;
      release(job);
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
      if (scriptURL && !fileMode) {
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

  function schedule() {
    if (modalOpen() || activeSearch || botTimer) return;
    const current = view();
    const hasMove = engine.legalMoves(current).length > 0;
    if (hasMove && botTurn()) {
      botTimer = window.setTimeout(() => {
        botTimer = 0;
        if (!modalOpen() && botTurn()) startSearch("bot");
      }, 210);
      return;
    }
    if (!analysisPanel.open) return;
    const result = evaluationCache.get(current);
    if (hasMove && (!result || result.quick)) {
      startSearch("analysis");
    } else {
      const missing = positions.find(position => !evaluationCache.has(position));
      if (missing) startSearch("history", missing);
    }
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
      currentHint = { position: view(), result: cached };
      update();
      return;
    }
    startSearch("hint");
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
    cueCells = [cells[cellIndex(...move.from)].button, cells[cellIndex(...move.to)].button];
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

  const field = name => settingsForm.elements.namedItem(name);
  function renderSetup() {
    const data = new FormData(settingsForm);
    const solo = data.get("mode") === "solo";
    get("side-setting").hidden = !solo;
    get("side-help").hidden = !solo;
    get("strength-setting").hidden = !solo;
    get("strength-help").hidden = !solo;
    const recommended = openingWinner[Number(data.get("size"))];
    setText(get("side-help"), recommended === undefined
      ? "Auto selects Alice. The perfect-play winner is unknown at this size."
      : `Auto selects ${players[recommended]}, who can force a win from the start.`);
    const helps = {
      casual: "Looks a couple of moves ahead and allows some variety.",
      standard: "Searches ahead with a short time limit.",
      expert: `Tries to solve boards up to ${engine.EXACT_SIZE} × ${engine.EXACT_SIZE} exactly and searches larger boards within a time limit.`
    };
    setText(get("strength-help"), helps[data.get("strength")]);
  }

  function showSetup(open) {
    settingsPanel.hidden = !open;
    get("board-well").hidden = open;
    get("board-actions").hidden = open;
    if (open) hintNote.hidden = true;
  }

  get("new-game").addEventListener("click", () => {
    cancelWork();
    field("mode").value = config.mode;
    field("size").value = String(config.n);
    field("side").value = config.sideChoice;
    field("strength").value = config.strength;
    renderSetup();
    showSetup(true);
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
  function cancelSetup() {
    showSetup(false);
    update();
    get("new-game").focus({ preventScroll: true });
  }
  for (const button of settingsPanel.querySelectorAll("[data-close-setup]")) {
    button.addEventListener("click", cancelSetup);
  }
  settingsPanel.addEventListener("keydown", event => {
    if (event.key === "Escape") cancelSetup();
  });
  settingsForm.addEventListener("change", renderSetup);
  settingsForm.addEventListener("submit", event => {
    event.preventDefault();
    const data = new FormData(settingsForm);
    const settings = validSettings({
      n: data.get("size"), mode: data.get("mode"),
      sideChoice: data.get("side"), strength: data.get("strength")
    });
    showSetup(false);
    loadMatch(settings, null);
    get("new-game").focus({ preventScroll: true });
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
    if (!analysisPanel.open && ["analysis", "history"].includes(activeSearch?.kind)) cancelWork();
    renderAnalysis();
    schedule();
  });

  if (typeof ResizeObserver === "function") new ResizeObserver(renderChart).observe(chart);
  const startingMatch = readSaved();
  renderRecords();
  loadMatch(startingMatch.settings, startingMatch.game);
})();
