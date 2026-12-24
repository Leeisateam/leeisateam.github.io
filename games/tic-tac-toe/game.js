/* User interface, match state, options, move history and replay. */
"use strict";

const MODES = ["0 players", "1 player", "2 players"];
const get = id => document.getElementById(id);
const storage = window.matchStorage("five-in-a-row.match.v1", get("match-save-note"));
const boardElement = get("board");
const editorElement = get("editor-board");
const optionGroups = {
  width: get("board-width"),
  height: get("board-height"),
  target: get("win-length"),
  mode: get("player-mode"),
  humanPlayer: get("player-side"),
  level: get("bot-level"),
  setupMode: get("setup-mode"),
  openingPlayer: get("opening-turn")
};
let settings = { width: 9, height: 9, target: 5, mode: 1, humanPlayer: 1, level: 10, setupMode: 0, openingPlayer: 1 };
let draftSettings = { ...settings };
let startingBoard = new Int8Array(settings.width * settings.height);
let draftBoard = startingBoard.slice();
let draftBrush = X;
let editorCells = [];
let editorWidth = 0;
let editorHeight = 0;
let editorFocusIndex = 0;
let moves = [];
let historyCursor = 0;
let rules;
let board;
let cells = [];
let turn;
let winner;
let winning;
let lastMove;
let remaining;
let focusIndex;
let paused;
let timer = null;
let route = null;
let optionsReturnFocus = null;
let evaluationVisible = true;

const symbol = side => side === X ? "X" : "O";
const humanSide = () => settings.humanPlayer === 1 ? X : O;
const startingSide = () => settings.setupMode === 1 && settings.openingPlayer === 2 ? O : X;
const reviewing = () => historyCursor < moves.length;

// Store only the starting position and legal moves. Rebuild the board and
// win state from the log instead of trusting a second copy of either.
function readMatch() {
  const saved = storage.load();
  const options = saved?.settings;
  if (!options) return null;
  const between = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
  if (!between(options.width, 3, 10) || !between(options.height, 3, 10) ||
      !between(options.target, 3, Math.min(6, Math.max(options.width, options.height))) ||
      !between(options.mode, 0, 2) || !between(options.humanPlayer, 1, 2) ||
      !between(options.level, 1, 10) || !between(options.setupMode, 0, 1) ||
      !between(options.openingPlayer, 1, 2)) return null;
  const geometry = makeRules(options.width, options.height, options.target);
  const initial = saved.startingBoard;
  if (!Array.isArray(initial) || initial.length !== geometry.size ||
      !initial.every(mark => [EMPTY, X, O].includes(mark)) ||
      (options.setupMode === 0 && initial.some(mark => mark !== EMPTY)) ||
      !initial.includes(EMPTY) || geometry.lines.some(line =>
        initial[line[0]] !== EMPTY && line.every(i => initial[i] === initial[line[0]]))) return null;
  if (!Array.isArray(saved.moves) || saved.moves.length > geometry.size ||
      !between(saved.cursor, 0, saved.moves.length)) return null;
  const replay = Int8Array.from(initial);
  let next = options.setupMode === 1 && options.openingPlayer === 2 ? O : X;
  let done = false;
  for (const move of saved.moves) {
    if (done || !between(move?.index, 0, geometry.size - 1) ||
        move.side !== next || replay[move.index] !== EMPTY) return null;
    replay[move.index] = next;
    done = winningCells(replay, geometry, move.index, next).size > 0 || !replay.includes(EMPTY);
    next = -next;
  }
  return saved;
}

function saveMatch(restored = false) {
  storage.save({settings, startingBoard: Array.from(startingBoard), moves,
    cursor: historyCursor, evaluationVisible}, restored);
}

function confirmReplacement() {
  return moves.length === 0 || confirm("Start a new match? Your current moves and history will be lost.");
}

function isBot(side) {
  return settings.mode === 0 || (settings.mode === 1 && side !== humanSide());
}

function playerName(side) {
  if (settings.mode === 0) return "Bot " + symbol(side);
  if (settings.mode === 1) return side === humanSide() ? "You" : "Bot";
  return "Player " + symbol(side);
}

function setText(id, value) {
  const element = get(id);
  if (element.textContent !== value) element.textContent = value;
}

function paintTile(tile, mark, width, index) {
  const row = Math.floor(index / width) + 1;
  const column = index % width + 1;
  const content = mark === EMPTY ? "empty" : symbol(mark);
  tile.firstElementChild.className = mark === EMPTY ? "mark" : "mark " + content.toLowerCase();
  tile.setAttribute("aria-label", "Row " + row + ", column " + column + ", " + content);
}

function updateTile(index) {
  paintTile(cells[index], board[index], rules.width, index);
}

function makeTiles(container, width, height, values) {
  container.style.setProperty("--columns", width);
  const gap = Math.max(width, height) > 6 ? 5 : 10;
  const heightLimitedWidth = (430 - (height - 1) * gap) / height * width + (width - 1) * gap;
  const naturalWidth = 124 * width + (width - 1) * gap;
  container.style.setProperty("--board-width", Math.round(Math.min(560, heightLimitedWidth, naturalWidth)) + "px");
  container.style.setProperty("--gap", gap + "px");
  container.style.setProperty("--cell-radius", (gap === 5 ? 7 : 15) + "px");
  const tiles = Array.from({ length: width * height }, (_, index) => {
    const tile = document.createElement("button");
    const mark = document.createElement("span");
    tile.type = "button";
    tile.className = "cell";
    tile.dataset.index = index;
    tile.tabIndex = index === 0 ? 0 : -1;
    mark.setAttribute("aria-hidden", "true");
    tile.append(mark);
    paintTile(tile, values[index], width, index);
    return tile;
  });
  container.replaceChildren(...tiles);
  return tiles;
}

function undoIndex() {
  if (reviewing() || moves.length === 0) return -1;
  if (settings.mode !== 1) return moves.length - 1;
  for (let i = moves.length - 1; i >= 0; i--) {
    if (moves[i].side === humanSide()) return i;
  }
  return -1;
}

function renderHistory() {
  const list = get("history-list");
  if (list.children.length !== moves.length) {
    const items = moves.map((move, i) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      const number = document.createElement("span");
      const mark = document.createElement("span");
      const coordinates = document.createElement("span");
      const row = Math.floor(move.index / rules.width) + 1;
      const column = move.index % rules.width + 1;
      button.type = "button";
      button.className = "history-move";
      button.setAttribute("aria-label", "Move " + (i + 1) + ", " + symbol(move.side) + ", row " + row + ", column " + column);
      number.className = "move-number";
      number.textContent = (i + 1) + ".";
      mark.className = "move-mark-" + symbol(move.side).toLowerCase();
      mark.textContent = symbol(move.side);
      coordinates.textContent = "(" + row + "," + column + ")";
      button.append(number, mark, coordinates);
      button.addEventListener("click", () => seekHistory(i + 1));
      item.append(button);
      return item;
    });
    list.replaceChildren(...items);
    if (!reviewing()) list.scrollTop = list.scrollHeight;
  }
  for (let i = 0; i < list.children.length; i++) {
    list.children[i].firstElementChild.setAttribute("aria-current", historyCursor === i + 1 ? "step" : "false");
  }
  setText("history-count", "Move " + historyCursor + " of " + moves.length + (reviewing() ? " · Replay" : ""));
  get("history-empty").hidden = moves.length > 0;
  get("history-start").disabled = historyCursor === 0;
  get("history-prev").disabled = historyCursor === 0;
  get("history-next").disabled = !reviewing();
  get("history-live").disabled = !reviewing();
  get("undo").disabled = undoIndex() < 0;
}

function seekHistory(index, restored = false) {
  stopTimer();
  historyCursor = Math.max(0, Math.min(index, moves.length));
  board = startingBoard.slice();
  turn = startingSide();
  winner = EMPTY;
  winning = new Set();
  lastMove = -1;
  remaining = board.reduce((count, mark) => count + Number(mark === EMPTY), 0);
  for (let i = 0; i < historyCursor; i++) {
    const move = moves[i];
    board[move.index] = move.side;
    remaining--;
    lastMove = move.index;
    winning = winningCells(board, rules, lastMove, move.side);
    winner = winning.size ? move.side : EMPTY;
    turn = winner || remaining === 0 ? move.side : -move.side;
  }
  cells.forEach((_, i) => updateTile(i));
  renderGame();
  renderEvaluation();
  saveMatch(restored);
  scheduleBot();
}

function undoMove() {
  const index = undoIndex();
  if (index < 0) return;
  moves.length = index;
  if (settings.mode === 0) paused = true;
  seekHistory(index);
}

function renderEvaluation() {
  if (!evaluationVisible) return;
  const evaluation = evaluateBoard(board, rules, turn, winner, remaining);
  get("eval-x").style.width = evaluation.xShare + "%";
  setText("eval-verdict", evaluation.verdict);
  setText("eval-detail", evaluation.detail);
}

function renderGame() {
  const done = winner !== EMPTY || remaining === 0;
  for (let i = 0; i < cells.length; i++) {
    cells[i].setAttribute("aria-disabled", String(reviewing() || done || isBot(turn) || board[i] !== EMPTY));
    cells[i].classList.toggle("last", i === lastMove);
    cells[i].classList.toggle("winning", winning.has(i));
  }

  let title;
  let detail;
  let state = symbol(turn).toLowerCase();
  if (reviewing()) {
    state = "pause";
    title = historyCursor === 0 ? "Starting position" : "Reviewing move " + historyCursor;
    detail = symbol(turn) + " to move. Select Live to return to the match.";
  } else if (winner !== EMPTY) {
    state = "done";
    title = settings.mode === 1 && winner === humanSide() ? "You win!" : playerName(winner) + " wins!";
    detail = symbol(winner) + " got " + rules.target + " in a row.";
  } else if (remaining === 0) {
    state = "done";
    title = "Draw";
    detail = "The board is full.";
  } else if (paused) {
    state = "pause";
    title = "Paused";
    detail = "Resume to let " + playerName(turn) + " move.";
  } else if (isBot(turn)) {
    title = playerName(turn) + " is thinking";
    detail = symbol(turn) + " to move.";
  } else {
    title = settings.mode === 1 ? "Your turn" : playerName(turn) + "’s turn";
    detail = "Choose an empty square to place " + symbol(turn) + ".";
  }
  get("status").dataset.state = state;
  setText("turn-title", title);
  setText("turn-detail", detail);

  for (const side of [X, O]) {
    const mark = symbol(side).toLowerCase();
    const active = !done && turn === side;
    get("player-" + mark).dataset.active = String(active);
    setText(mark + "-name", playerName(side));
    setText(mark + "-turn", active ? "To move" : "");
  }
  setText("game-objective", "Get " + rules.target + " in a row horizontally, vertically or diagonally.");
  setText("match-mode", MODES[settings.mode]);
  setText("match-board", rules.width + " × " + rules.height);
  setText("match-win", rules.target + " in a row");
  setText("match-bot", settings.level + " / 10");
  get("match-bot-row").hidden = settings.mode === 2;
  get("pause").hidden = settings.mode !== 0 || done;
  get("pause").disabled = reviewing();
  setText("pause", paused ? "Resume" : "Pause");
  renderHistory();
}

function stopTimer() {
  clearTimeout(timer);
  timer = null;
}

function scheduleBot() {
  stopTimer();
  if (route !== "game" || document.hidden || reviewing() || paused || winner !== EMPTY || remaining === 0 || !isBot(turn)) return;
  timer = setTimeout(() => {
    timer = null;
    const move = chooseMove(board, rules, turn, settings.level);
    if (move >= 0) play(move);
  }, settings.mode === 0 ? 420 : 180);
}

function play(index) {
  if (reviewing() || winner !== EMPTY || remaining === 0 || board[index] !== EMPTY) return;
  moves.push({ index, side: turn });
  historyCursor = moves.length;
  board[index] = turn;
  remaining--;
  lastMove = index;
  winning = winningCells(board, rules, index, turn);
  if (winning.size) {
    winner = turn;
  } else if (remaining > 0) {
    turn = -turn;
  }
  updateTile(index);
  renderGame();
  renderEvaluation();
  saveMatch();
  scheduleBot();
}

function startGame(saved = null) {
  stopTimer();
  rules = makeRules(settings.width, settings.height, settings.target);
  board = startingBoard.slice();
  moves = saved?.moves ?? [];
  historyCursor = 0;
  turn = startingSide();
  winner = EMPTY;
  winning = new Set();
  lastMove = -1;
  remaining = board.reduce((count, mark) => count + Number(mark === EMPTY), 0);
  focusIndex = 0;
  paused = Boolean(saved && settings.mode === 0);

  boardElement.setAttribute("aria-label", rules.width + " columns by " + rules.height + " rows Five in a Row board");
  cells = makeTiles(boardElement, rules.width, rules.height, board);
  seekHistory(saved?.cursor ?? 0, Boolean(saved));
}

function resizeDraftBoard(previousWidth, previousHeight) {
  const resized = new Int8Array(draftSettings.width * draftSettings.height);
  for (let r = 0; r < Math.min(previousHeight, draftSettings.height); r++) {
    for (let c = 0; c < Math.min(previousWidth, draftSettings.width); c++) {
      resized[r * draftSettings.width + c] = draftBoard[r * previousWidth + c];
    }
  }
  draftBoard = resized;
}

function setupError() {
  if (draftSettings.setupMode !== 1) return "";
  const geometry = makeRules(draftSettings.width, draftSettings.height, draftSettings.target);
  if (geometry.lines.some(line => {
    const mark = draftBoard[line[0]];
    return mark !== EMPTY && line.every(index => draftBoard[index] === mark);
  })) return "This position already contains a winning line. Remove a piece before starting.";
  if (!draftBoard.includes(EMPTY)) return "Leave at least one empty square to start a game.";
  return "";
}

function renderEditor() {
  const custom = draftSettings.setupMode === 1;
  get("position-editor").hidden = !custom;
  if (custom) {
    if (editorWidth !== draftSettings.width || editorHeight !== draftSettings.height) {
      editorWidth = draftSettings.width;
      editorHeight = draftSettings.height;
      editorFocusIndex = 0;
      editorCells = makeTiles(editorElement, editorWidth, editorHeight, draftBoard);
    } else {
      editorCells.forEach((tile, i) => paintTile(tile, draftBoard[i], editorWidth, i));
    }
    for (const button of get("editor-brush").children) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.value) === draftBrush));
    }
  }
  const error = setupError();
  setText("setup-warning", error);
  get("setup-warning").hidden = !error;
  get("start-game").disabled = Boolean(error);
}

function renderOptions() {
  const maxTarget = Math.min(6, Math.max(draftSettings.width, draftSettings.height));
  draftSettings.target = Math.max(3, Math.min(maxTarget, draftSettings.target));

  for (const [key, group] of Object.entries(optionGroups)) {
    for (const button of group.children) {
      const value = Number(button.dataset.value);
      button.setAttribute("aria-pressed", String(value === draftSettings[key]));
      button.disabled = (key === "target" && value > maxTarget) ||
        (key === "level" && draftSettings.mode === 2) ||
        (key === "humanPlayer" && draftSettings.mode !== 1);
    }
  }
  setText("difficulty-help", draftSettings.mode === 2 ? "Bot difficulty applies when a bot is playing." : "Level 1 moves randomly. Level 10 searches the deepest.");
  setText("side-help", draftSettings.mode === 1 ? "X opens an empty board. For a custom position, choose whose turn it is." : "Side selection is available in 1-player mode.");
  renderEditor();
}

function createChoices(key, min, max) {
  const group = optionGroups[key];
  for (let value = min; value <= max; value++) {
    const button = document.createElement("button");
    button.className = "choice";
    button.type = "button";
    button.dataset.value = value;
    button.textContent = key === "humanPlayer" ? "Player " + value + " (" + (value === 1 ? "X" : "O") + ")" :
      key === "mode" ? MODES[value] :
      key === "setupMode" ? (value === 0 ? "Empty board" : "Custom position") :
      key === "openingPlayer" ? (value === 1 ? "X to move" : "O to move") : String(value);
    if (key === "mode" || key === "humanPlayer") {
      const description = document.createElement("span");
      description.className = "mode-description";
      description.textContent = key === "mode" ? ["AI vs AI", "Human vs AI", "Human vs human"][value] :
        value === 1 ? "First" : "Second";
      button.append(description);
    }
    button.addEventListener("click", () => {
      if (button.disabled) return;
      const previousWidth = draftSettings.width;
      const previousHeight = draftSettings.height;
      draftSettings[key] = value;
      if (key === "width" || key === "height") resizeDraftBoard(previousWidth, previousHeight);
      renderOptions();
    });
    group.append(button);
  }
}

function loadOptions() {
  draftSettings = { ...settings };
  draftBoard = startingBoard.slice();
  draftBrush = X;
  renderOptions();
}

function createBrushes() {
  for (const mark of [X, O, EMPTY]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice";
    button.dataset.value = mark;
    button.textContent = mark === EMPTY ? "Erase" : symbol(mark);
    button.addEventListener("click", () => {
      draftBrush = mark;
      renderEditor();
    });
    get("editor-brush").append(button);
  }
}

function showRoute(next) {
  if (next === route) return;
  route = next;
  get("game-view").hidden = route !== "game";
  get("options-view").hidden = route !== "options";
  if (route === "options") loadOptions();
  scheduleBot();
}

function readRoute() {
  return location.hash === "#options" ? "options" : "game";
}

function openOptions() {
  if (route === "options") return;
  try {
    history.pushState({fiveInARowOptions: true}, "", "#options");
  } catch {
    // Embedded previews may restrict history updates.
  }
  showRoute("options");
  get("options-heading").focus();
}

function closeOptions(focusId) {
  if (readRoute() === "options" && history.state?.fiveInARowOptions) {
    // Pop the entry created by opening Options, rather than pushing a second
    // game entry that would send Back straight into Options again.
    if (optionsReturnFocus) return;
    optionsReturnFocus = focusId;
    history.back();
    return;
  } else {
    // A direct visit to #options has no preceding in-app game entry.
    try { history.replaceState(null, "", location.pathname + location.search); } catch {}
  }
  showRoute("game");
  get(focusId).focus();
}

function onRouteChange() {
  const next = readRoute();
  if (next === route) return;
  showRoute(next);
  get(next === "options" ? "options-heading" : optionsReturnFocus ?? "open-options").focus();
  optionsReturnFocus = null;
}

boardElement.addEventListener("click", event => {
  const tile = event.target.closest(".cell");
  if (tile && tile.getAttribute("aria-disabled") === "false") play(Number(tile.dataset.index));
});
boardElement.addEventListener("focusin", event => {
  const tile = event.target.closest(".cell");
  if (!tile) return;
  cells[focusIndex].tabIndex = -1;
  focusIndex = Number(tile.dataset.index);
  tile.tabIndex = 0;
});
function moveBoardFocus(event, tiles, width, height) {
  const tile = event.target.closest(".cell");
  if (!tile) return;
  const index = Number(tile.dataset.index);
  const row = Math.floor(index / width);
  const column = index % width;
  let next;
  switch (event.key) {
    case "ArrowLeft": next = index - (column > 0 ? 1 : 0); break;
    case "ArrowRight": next = index + (column < width - 1 ? 1 : 0); break;
    case "ArrowUp": next = index - (row > 0 ? width : 0); break;
    case "ArrowDown": next = index + (row < height - 1 ? width : 0); break;
    case "Home": next = index - column; break;
    case "End": next = index - column + width - 1; break;
    default: return;
  }
  event.preventDefault();
  tiles[next].focus();
}
boardElement.addEventListener("keydown", event => moveBoardFocus(event, cells, rules.width, rules.height));
editorElement.addEventListener("click", event => {
  const tile = event.target.closest(".cell");
  if (!tile) return;
  const index = Number(tile.dataset.index);
  draftBoard[index] = draftBrush;
  renderEditor();
});
editorElement.addEventListener("focusin", event => {
  const tile = event.target.closest(".cell");
  if (!tile) return;
  editorCells[editorFocusIndex].tabIndex = -1;
  editorFocusIndex = Number(tile.dataset.index);
  tile.tabIndex = 0;
});
editorElement.addEventListener("keydown", event => moveBoardFocus(event, editorCells, editorWidth, editorHeight));

get("open-options").addEventListener("click", openOptions);
get("cancel-options").addEventListener("click", () => closeOptions("open-options"));
get("restart").addEventListener("click", () => {
  if (confirmReplacement()) startGame();
});
get("undo").addEventListener("click", undoMove);
get("history-start").addEventListener("click", () => seekHistory(0));
get("history-prev").addEventListener("click", () => seekHistory(historyCursor - 1));
get("history-next").addEventListener("click", () => seekHistory(historyCursor + 1));
get("history-live").addEventListener("click", () => seekHistory(moves.length));
get("clear-editor").addEventListener("click", () => {
  draftBoard.fill(EMPTY);
  renderEditor();
});
get("toggle-eval").addEventListener("click", () => {
  evaluationVisible = !evaluationVisible;
  get("eval-content").hidden = !evaluationVisible;
  get("toggle-eval").setAttribute("aria-expanded", String(evaluationVisible));
  setText("toggle-eval", evaluationVisible ? "Hide" : "Show");
  renderEvaluation();
  saveMatch();
});
get("pause").addEventListener("click", () => {
  paused = !paused;
  renderGame();
  scheduleBot();
});
get("start-game").addEventListener("click", () => {
  if (setupError() || !confirmReplacement()) return;
  settings = { ...draftSettings };
  startingBoard = settings.setupMode === 1 ? draftBoard.slice() : new Int8Array(settings.width * settings.height);
  startGame();
  closeOptions("game-heading");
});
window.addEventListener("hashchange", onRouteChange);
window.addEventListener("popstate", onRouteChange);
// Stop background play when leaving this page. Resume if restored by browser Back.
window.addEventListener("pagehide", stopTimer);
window.addEventListener("pageshow", scheduleBot);
document.addEventListener("visibilitychange", scheduleBot);

createChoices("width", 3, 10);
createChoices("height", 3, 10);
createChoices("target", 3, 6);
createChoices("mode", 0, 2);
createChoices("humanPlayer", 1, 2);
createChoices("level", 1, 10);
createChoices("setupMode", 0, 1);
createChoices("openingPlayer", 1, 2);
createBrushes();
const saved = readMatch();
if (saved) {
  settings = saved.settings;
  startingBoard = Int8Array.from(saved.startingBoard);
  evaluationVisible = saved.evaluationVisible !== false;
  get("eval-content").hidden = !evaluationVisible;
  get("toggle-eval").setAttribute("aria-expanded", String(evaluationVisible));
  setText("toggle-eval", evaluationVisible ? "Hide" : "Show");
}
startGame(saved);
showRoute(readRoute());
