(() => {
  "use strict";

  const E = window.TurningTiles;
  const $ = id => document.getElementById(id);
  const board = $("board");
  const storage = window.matchStorage("turning-tiles.match.v1", $("match-save-note"));
  const colours = { B: "Blue", R: "Red", ".": "Black" };
  const faces = { B: "moon", R: "sun", ".": "dark" };
  const levels = { easy: "Easy", normal: "Normal", expert: "Expert" };
  const speeds = { slow: 2400, normal: 1250, fast: 380 };
  const defaults = {
    mode: "solo", side: "B", level: "normal", size: 7, number: 0, custom: null,
    watchB: "expert", watchR: "expert", speed: "normal", paused: false
  };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let match, positions, cursor, advice, computerTimer, flight, feedbackTimer;
  const current = () => positions[cursor];
  const reviewing = () => cursor < match.moves.length;
  const watching = () => match.mode === "watch";
  const isComputer = p => watching() || (match.mode === "solo" && p.turn !== match.side);
  const difficulty = side => watching() ? match["watch" + side] : match.level;
  const humanTurn = () => !reviewing() && !isComputer(current()) && !flight;
  const plural = n => n === 1 ? "1 move" : n + " moves";

  // Presets are paired so that even the strongest opponent is beatable
  // whichever side the solo player picks. Local games can access both sets.
  function count(s) {
    return E.boards[s.size].length / (s.mode === "solo" ? 2 : 1);
  }

  function opening(s) {
    if (s.custom) return s.custom;
    const index = s.mode === "solo" ? 2 * s.number + Number(s.side === "R") : s.number;
    return { layout: E.boards[s.size][index], turn: "B" };
  }

  // A win belongs to a layout, independent of the current match or its
  // place in the picker. Only a higher difficulty improves the record.
  const progressKey = "turning-tiles.wins.v1";
  function progress() {
    try {
      const wins = JSON.parse(localStorage.getItem(progressKey));
      if (wins && typeof wins === "object" && !Array.isArray(wins)) {
        return Object.fromEntries(Object.entries(wins).filter(([, level]) =>
          typeof level === "string" && Object.hasOwn(levels, level)));
      }
    } catch { /* The board picker also works without local storage. */ }
    return {};
  }

  function recordWin() {
    const wins = progress();
    const { layout } = opening(match);
    const order = Object.keys(levels);
    if (order.indexOf(match.level) <= order.indexOf(wins[layout])) return;
    wins[layout] = match.level;
    try { localStorage.setItem(progressKey, JSON.stringify(wins)); } catch { /* Optional record. */ }
  }

  function restore(saved) {
    if (!saved || !["solo", "local", "watch"].includes(saved.mode) ||
        !["B", "R"].includes(saved.side) || typeof saved.level !== "string" || !Object.hasOwn(levels, saved.level) ||
        ![5, 7, 9].includes(saved.size) || !Number.isInteger(saved.number) ||
        saved.number < 0 || saved.number >= count(saved) ||
        (saved.custom !== null && !["B", "R"].includes(saved.custom?.turn))) return false;
    const { layout, turn } = opening(saved);
    const line = E.replay(layout, turn, saved.moves);
    if (!line || Math.min(line[0].height, line[0].width) < 3 || !E.legalMoves(line[0]).length) return false;
    match = { ...defaults, ...saved };
    if (![match.watchB, match.watchR].every(level => typeof level === "string" && Object.hasOwn(levels, level)) ||
        typeof match.speed !== "string" || !Object.hasOwn(speeds, match.speed) ||
        typeof match.paused !== "boolean") return false;
    positions = line;
    return true;
  }

  function start(settings, restored = false) {
    stopFlight();
    if (!restored) {
      match = { ...settings, moves: [], paused: false };
      const { layout, turn } = opening(match);
      positions = [E.parse(layout, turn)];
    }
    cursor = match.moves.length;
    advice = null;
    const { width, height } = current();
    makeBoard(board, current());
    $("board-name").textContent = width + " × " + height + "  ·  " +
      (match.custom ? "Custom board" : "Board " + (match.number + 1));
    for (const side of ["B", "R"]) {
      const role = match.mode === "local" ? "Player " + (positions[0].turn === side ? 1 : 2) :
        !watching() && match.side === side ? "You" : levels[difficulty(side)] + " AI";
      $(colours[side].toLowerCase() + "-player").textContent = role;
    }
    $("match").hidden = false;
    refresh(true);
    storage.save(match, restored);
  }

  function text(tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    return el;
  }

  function makeGrid(grid, p) {
    grid.style.setProperty("--w", p.width);
    grid.style.setProperty("--h", p.height);
    grid.replaceChildren();
    for (let y = 0; y < p.height; y++) {
      const row = document.createElement("div");
      row.setAttribute("role", "row");
      for (let x = 0; x < p.width; x++) {
        const cell = document.createElement("div");
        cell.setAttribute("role", "gridcell");
        const button = document.createElement("button");
        button.type = "button";
        button.tabIndex = -1;
        button.dataset.square = y * p.width + x;
        cell.append(button);
        row.append(cell);
      }
      grid.append(row);
    }
  }

  const tile = (grid, i) => grid.querySelector('[data-square="' + i + '"]');

  function makeBoard(grid, p) {
    makeGrid(grid, p);
    const area = grid.parentElement;
    const { width, height } = p;
    const long = Math.max(width, height);
    area.style.width = 100 * width / long + "%";
    area.style.setProperty("--board-height", 100 * height / long + "%");
    area.style.setProperty("--w", width);
    area.style.setProperty("--h", height);
    const rows = area.querySelector(".rows");
    const columns = area.querySelector(".columns");
    columns.replaceChildren(...Array.from({ length: width }, (_, i) => text("span", String.fromCharCode(65 + i))));
    rows.replaceChildren(...Array.from({ length: height }, (_, i) => text("span", height - i)));
    for (const old of area.querySelectorAll(".mirror")) old.remove();
    for (const labels of [rows, columns]) {
      const mirror = labels.cloneNode(true);
      mirror.classList.add("mirror");
      labels.after(mirror);
    }
  }

  function focusTile(grid, i, focus) {
    grid.querySelector('[tabindex="0"]')?.setAttribute("tabindex", "-1");
    const next = tile(grid, i);
    next.tabIndex = 0;
    if (focus) next.focus({ preventScroll: true });
  }

  function arrow(p, to) {
    const diff = to - p.token;
    if (Math.abs(diff) >= p.width) return diff < 0 ? "north" : "south";
    return diff < 0 ? "west" : "east";
  }

  function paintBoard(grid, p, previous, routes, highlight) {
    const last = previous ? [previous.token, ...E.path(previous, p.token)] : [];
    grid.querySelectorAll("button").forEach((button, i) => {
      const face = p.cells[i];
      const available = routes.includes(i);
      let label = E.coordinate(p, i) + ", " + colours[face];
      button.className = "tile " + faces[face];
      if (i === p.token) {
        label += ", star";
        if (routes.length) button.classList.add("origin");
      }
      else if (last.includes(i)) button.classList.add("trail");
      if (available) {
        const direction = arrow(p, i);
        button.classList.add("legal", direction);
        label += ", move " + E.path(p, i).length + " " + direction;
      }
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-disabled", String(!available));
    });
    if (highlight?.options) markChoice(grid, p, highlight);
    const token = grid.parentElement.querySelector(".token");
    token.style.left = p.token % p.width * 100 / p.width + "%";
    token.style.top = Math.floor(p.token / p.width) * 100 / p.height + "%";
    focusTile(grid, p.token, grid.contains(document.activeElement));
  }

  function markChoice(grid, p, { to, options }) {
    const button = tile(grid, to);
    button.classList.add("suggested", arrow(p, to));
    const description = to === options[0].to ? ", suggested move" : ", previewed move";
    button.setAttribute("aria-label", button.getAttribute("aria-label") + description);
  }

  function showTurn(legal) {
    const p = current();
    const end = !legal.length;
    const side = end ? E.other(p.turn) : p.turn;
    const solo = match.mode === "solo";
    const playback = watching() && !end && !reviewing();
    let title, instruction;
    if (reviewing()) {
      title = cursor ? "After move " + cursor : "Starting position";
      instruction = colours[side] + " to move.";
    } else if (end) {
      title = solo && side === match.side ? "You win!" : colours[side] + " wins!";
      instruction = colours[p.turn] + " has no moves left.";
    } else if (isComputer(p)) {
      title = colours[side] + "’s turn";
      instruction = playback && match.paused ? "Paused. Step or resume play." : "The computer is thinking…";
    } else {
      title = solo ? "Your turn" : colours[side] + "’s turn";
      instruction = "Pick a " + colours[side].toLowerCase() + " tile with an arrow.";
    }
    if (advice?.to !== undefined) {
      const square = E.coordinate(p, advice.to);
      instruction = reviewing() ? colours[side] + " could play " + square + "." : "Select " + square + " to play this move.";
    }
    $("banner").dataset.side = side;
    $("banner").classList.toggle("finished", end);
    $("status").textContent = title;
    $("instruction").textContent = instruction;
    $("again").hidden = !(end || reviewing());
    $("again").textContent = reviewing() ? "Go to end" : match.custom ? "Play again" : "Next board";
    $("pause").hidden = $("step").hidden = !playback;
    $("pause").querySelector("use").setAttribute("href", match.paused ? "#i-play" : "#i-pause");
    $("pause").querySelector("span").textContent = match.paused ? "Play" : "Pause";
    const retry = reviewing() && !isComputer(p);
    $("retry-move").hidden = !retry;
    $("undo").hidden = playback || retry;
    $("undo").disabled = !undoCount();
    $("review-game").hidden = !end;
    $("hint").hidden = end || playback;
    $("hint").disabled = end || (!reviewing() && isComputer(p));
    $("hint").setAttribute("aria-pressed", String(!!advice));
    $("restart").disabled = !match.moves.length;
  }

  // A separate five-square game shows how both players move the same star.
  let exampleStep;
  function example(step) {
    exampleStep = step;
    const first = positions[0].turn;
    const second = E.other(first);
    const layout = "*" + first.repeat(2) + second.repeat(2);
    const p = E.replay(layout, first, [2, 3])[step];
    const legal = E.legalMoves(p);
    $("demo").replaceChildren(...p.cells.map((face, i) => {
      const item = document.createElement("span");
      item.className = faces[face];
      if (i === p.token) item.classList.add("star");
      if (legal.includes(i)) item.classList.add("east");
      return item;
    }));
    $("explanation").textContent = [
      colours[first] + " can slide one or two tiles. Every tile the star enters flips to black.",
      colours[first] + " slid two tiles. Now " + colours[second] + " moves the same star from here.",
      colours[second] + " stopped after one tile. " + colours[first] + " can’t move, so " + colours[second] + " wins!"
    ][step];
    $("demo-next").querySelector("span").textContent = step === 2 ? "Replay" : "Next step";
    $("demo-next").querySelector("use").setAttribute("href", step === 2 ? "#i-restart" : "#i-next");
  }
  $("demo-next").addEventListener("click", () => example((exampleStep + 1) % 3));

  function history(rebuild) {
    const total = match.moves.length;
    $("count").textContent = plural(total);
    $("history").hidden = !!advice || !total;
    $("suggestion").hidden = !advice;
    $("example").hidden = !!advice || !!total;
    $("log").hidden = $("playback").hidden = !total;
    if (!total) {
      if (rebuild) example(0);
      return;
    }
    if (rebuild) {
      const side = positions[0].turn;
      $("first-side").textContent = colours[side];
      $("second-side").textContent = colours[E.other(side)];
      $("moves").replaceChildren();
      let row;
      for (let i = 0; i < total; i++) {
        if (i % 2 === 0) {
          row = $("moves").insertRow();
          row.append(text("th", i / 2 + 1));
          row.insertCell();
          row.insertCell();
        }
        const p = positions[i];
        const from = E.coordinate(p, p.token);
        const to = E.coordinate(p, match.moves[i]);
        const move = text("button", from + " → " + to);
        move.setAttribute("aria-label", move.textContent + ", review move " + (i + 1) + " by " + colours[p.turn]);
        move.dataset.ply = i + 1;
        row.cells[1 + i % 2].append(move);
      }
    }
    const log = $("log");
    log.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const active = log.querySelector('[data-ply="' + cursor + '"]');
    if (active) {
      active.setAttribute("aria-current", "step");
      const { top, bottom } = active.getBoundingClientRect();
      const box = log.getBoundingClientRect();
      const header = log.querySelector("thead").offsetHeight;
      if (top < box.top + header) log.scrollTop += top - box.top - header;
      else if (bottom > box.bottom) log.scrollTop += bottom - box.bottom;
    } else log.scrollTop = 0;
    $("first").disabled = $("previous").disabled = cursor === 0;
    $("next").disabled = $("live").disabled = !reviewing();
    $("live").textContent = E.legalMoves(positions.at(-1)).length ? "Live" : "End";
  }

  function refresh(rebuild = false) {
    clearTimeout(feedbackTimer);
    const legal = E.legalMoves(current());
    showTurn(legal);
    cancelDrag();
    const routes = !reviewing() && !isComputer(current()) ? legal : [];
    paintBoard(board, current(), positions[cursor - 1], routes, advice);
    history(rebuild);
    scheduleComputer();
  }

  // On phones the board sits between the player banner and the move log.
  // Bring the relevant pair into view without scrolling a zoomed page.
  function revealPosition() {
    if (window.visualViewport?.scale > 1 || document.querySelector("dialog[open]")) return;
    const frame = board.closest(".frame").getBoundingClientRect();
    const players = $("banner").parentElement.getBoundingClientRect();
    let { top, bottom } = frame;
    if (players.bottom < top) {
      const reading = advice || reviewing();
      const last = advice ? $("outcome") : reviewing() ? $("live") : $("restart");
      bottom = last.getBoundingClientRect().bottom;
      if (!reading) top = players.top;
      // Give the board priority when the whole group cannot fit.
      top = Math.max(top, Math.min(frame.top, frame.bottom - innerHeight + 16));
    }
    const shift = Math.min(top - 8, Math.max(0, bottom + 8 - innerHeight));
    if (Math.abs(shift) > 1) window.scrollBy(0, shift);
  }

  // Positions are immutable. A hint, an Expert turn and a later review
  // can all reuse the same calculation. Most boards finish immediately.
  const analyses = new WeakMap();
  function analyse(p) {
    if (!analyses.has(p)) analyses.set(p, search(p));
    return analyses.get(p);
  }

  async function search(p) {
    const fast = E.analyse(p, Infinity, 8000);
    if (fast) return fast;
    if (!window.Worker || !/^https?:$/.test(location.protocol)) return E.recommend(p);
    return new Promise(resolve => {
      let worker, done = false;
      const timer = setTimeout(() => finish(), 750);
      function finish(options) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        worker?.terminate();
        resolve(options || E.recommend(p));
      }
      try {
        worker = new Worker("engine.js");
        worker.onmessage = event => finish(event.data);
        worker.onerror = event => { event.preventDefault(); finish(); };
        worker.postMessage(p);
      } catch { finish(); }
    });
  }

  function cancelComputer() {
    clearTimeout(computerTimer);
    computerTimer = null;
  }

  function scheduleComputer() {
    cancelComputer();
    if (!match || (watching() && match.paused) || flight || reviewing() ||
        document.hidden || document.querySelector("dialog[open]") ||
        !isComputer(current()) || !E.legalMoves(current()).length) return;
    queueComputer(watching() ? speeds[match.speed] : 580);
  }

  function queueComputer(delay) {
    const p = current();
    const level = difficulty(p.turn);
    const analysis = level === "expert" ? analyse(p) : null;
    const id = setTimeout(async () => {
      const options = await analysis;
      if (computerTimer !== id || current() !== p) return;
      move(options ? E.best(options) : E.choose(p, level));
    }, delay);
    computerTimer = id;
  }

  $("pause").addEventListener("click", () => {
    match.paused = !match.paused;
    storage.save(match);
    scheduleComputer();
    showTurn(E.legalMoves(current()));
  });
  $("step").addEventListener("click", () => {
    stopFlight();
    match.paused = true;
    storage.save(match);
    cancelComputer();
    showTurn(E.legalMoves(current()));
    queueComputer(0);
  });

  function move(to) {
    const p = current();
    const next = E.play(p, to);
    if (!next || flight || reviewing()) return;
    advice = null;
    match.moves.push(to);
    positions.push(next);
    cursor++;
    if (match.mode === "solo" && !match.custom && p.turn === match.side && !E.legalMoves(next).length) recordWin();
    storage.save(match);
    refresh(true);
    if (!isComputer(p)) revealPosition();
    animateMove(p, to);
  }

  function undoCount() {
    if (!cursor || reviewing() || watching()) return 0;
    if (isComputer(positions[cursor - 1])) return cursor >= 2 ? 2 : 0;
    return 1;
  }

  function undo() {
    const n = undoCount();
    if (n) rewind(cursor - n);
  }

  function rewind(ply) {
    stopFlight();
    cursor = ply;
    match.moves.length = cursor;
    positions.length = cursor + 1;
    advice = null;
    storage.save(match);
    refresh(true);
    revealPosition();
  }

  function review(ply, options) {
    stopFlight();
    advice = null;
    cursor = Math.max(0, Math.min(ply, match.moves.length));
    if (options) suggest(options);
    refresh();
    revealPosition();
  }

  function suggest(options, choice = options[0]) {
    const p = current();
    const { to, score, win, plies } = choice;
    const reply = E.play(p, to);
    const responses = E.legalMoves(reply);
    const opponent = colours[reply.turn];
    const winner = win ? colours[p.turn] : opponent;
    advice = { options, to };
    $("explore").hidden = false;
    $("compare").hidden = options.length === 1;
    $("advice").textContent = (score === options[0].score ? "Try " : E.coordinate(p, p.token) + " → ") +
      E.coordinate(p, to);
    $("reason").textContent = !responses.length ? "That leaves " + opponent + " without a move." :
      responses.length === 1 ? opponent + " has to go to " + E.coordinate(reply, responses[0]) + "." :
      opponent + " will have " + responses.length + " possible replies.";
    if (reviewing() && match.moves[cursor] !== to) {
      const played = options.find(move => move.to === match.moves[cursor]);
      const result = played.win === null ? "" : " " + (played.win ? colours[p.turn] : opponent) + " can win.";
      $("reason").textContent = "Played " + E.coordinate(p, played.to) + "." + result;
    }
    $("outcome").textContent = win === null ? "The result is uncertain on this board." :
      plies === null ? winner + " can force a win." :
      plies === 1 ? "That wins the game." :
      winner + " wins in " + plural(plies) + " with best play.";
  }

  async function hint() {
    if (advice) {
      advice = null;
      refresh();
      revealPosition();
      return;
    }
    const pending = {};
    advice = pending;
    $("compare").hidden = $("explore").hidden = true;
    $("advice").textContent = "Looking ahead…";
    $("reason").textContent = $("outcome").textContent = "";
    refresh();
    const options = await analyse(current());
    if (advice !== pending) return;
    suggest(options);
    refresh();
    revealPosition();
  }

  $("compare").addEventListener("click", () => {
    const p = current();
    const { options } = advice;
    $("analysis-info").textContent = colours[p.turn] + " to move from " + E.coordinate(p, p.token) +
      ". The last column shows who wins if both players make their best moves.";
    $("options").replaceChildren(...options.map(choice => {
      const { to, win, plies } = choice;
      const row = document.createElement("button");
      row.className = "option-row";
      if (to === advice.to) row.setAttribute("aria-current", "true");
      const label = text("strong", E.coordinate(p, to));
      if (to === match.moves[cursor]) label.append(text("small", "Played"));
      else if (choice === options[0]) label.append(text("small", "Hint"));
      const replies = E.legalMoves(E.play(p, to)).length;
      const reply = text("span", replies);
      const note = text("span", replies === 1 ? " reply" : " replies");
      note.className = "sr-only";
      reply.append(note);
      const side = win ? p.turn : E.other(p.turn);
      const result = text("span", win === null ? "Uncertain" : colours[side] + (plies ? " in " + plies : " wins"));
      if (win !== null) result.className = side === "B" ? "blue" : "red";
      row.append(label, reply, result);
      row.addEventListener("click", () => {
        $("analysis").close();
        suggest(options, choice);
        refresh();
        revealPosition();
      });
      return row;
    }));
    openDialog("analysis");
  });

  // A mistake is a missed win only when both outcomes have been proved.
  let reportId = 0;
  $("review-game").addEventListener("click", async () => {
    const id = ++reportId;
    const list = $("review-list");
    const report = $("report");
    const line = positions;
    const winner = colours[E.other(current().turn)];
    list.replaceChildren();
    $("report-info").textContent = "Checking the moves…";
    openDialog("report");
    let misses = 0, lastMiss, uncertain = false;
    for (let i = 0; i < line.length - 1; i++) {
      const p = line[i];
      const options = await analyse(p);
      if (id !== reportId || !report.open || line !== positions) return;
      const best = options[0];
      const played = options.find(m => m.to === line[i + 1].token);
      const missed = best.win === true && played.win === false;
      if (missed) {
        misses++;
        lastMiss = colours[p.turn] + " missed a win on move " + (i + 1) + ".";
      }
      const unknown = best.win === null || played.win === null;
      uncertain ||= unknown;
      const verdict = options.length === 1 ? "Only move" : missed ? "Missed win" : unknown ? "Uncertain" :
        played.plies === null || best.plies === null ? (played.win ? "Winning" : "No win") :
        played.score === best.score ? (played.win ? "Best move" : "Best defense") :
        played.win ? "Slower win" : "Shorter defense";
      const row = document.createElement("button");
      row.className = "option-row" + (missed ? " missed" : "");
      const move = text("strong", E.coordinate(p, p.token) + " → " + E.coordinate(p, played.to));
      move.className = p.turn === "B" ? "blue" : "red";
      const prefix = text("span", colours[p.turn] + " move ");
      prefix.className = "sr-only";
      row.append(prefix, text("span", i + 1), move, text("span", verdict));
      row.addEventListener("click", () => {
        report.close();
        review(i, options);
        $("dismiss").focus({ preventScroll: true });
      });
      list.append(row);
    }
    $("report-info").textContent = winner + " won in " + plural(line.length - 1) + ". " +
      (misses === 1 ? lastMiss : misses ? misses + " winning chances were missed." :
        uncertain ? "Some positions are uncertain." : "Neither side missed a forced win.");
  });

  $("undo").addEventListener("click", undo);
  $("hint").addEventListener("click", hint);
  $("dismiss").addEventListener("click", () => { hint(); $("hint").focus(); });
  $("first").addEventListener("click", () => review(0));
  $("previous").addEventListener("click", () => review(cursor - 1));
  $("next").addEventListener("click", () => review(cursor + 1));
  $("live").addEventListener("click", () => review(match.moves.length));
  $("moves").addEventListener("click", event => {
    if (event.target.dataset.ply) review(Number(event.target.dataset.ply));
  });
  $("again").addEventListener("click", () => {
    if (reviewing()) review(match.moves.length);
    else {
      start({ ...match, number: (match.number + 1) % count(match) });
      revealPosition();
    }
  });

  // One tab stop for each grid. All squares can be inspected with the arrow keys.
  function gridKeys(grid, position) {
    grid.addEventListener("keydown", event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const p = position();
      const i = Number(event.target.dataset.square);
      const x = i % p.width;
      const targets = {
        ArrowLeft: x > 0 ? i - 1 : i,
        ArrowRight: x < p.width - 1 ? i + 1 : i,
        ArrowUp: i >= p.width ? i - p.width : i,
        ArrowDown: i + p.width < p.cells.length ? i + p.width : i,
        Home: p.token
      };
      if (!Object.hasOwn(targets, event.key)) return;
      event.preventDefault();
      focusTile(grid, targets[event.key], true);
      tile(grid, targets[event.key]).scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  document.addEventListener("keydown", event => {
    if (document.querySelector("dialog[open]")) return;
    if (event.key === "Escape") {
      if (advice) hint();
      else if (reviewing()) review(match.moves.length);
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
      event.preventDefault();
      undo();
    }
  });

  // A fast swipe can otherwise start a browser fling and swallow the next
  // tap (for example, Undo). Leave scrolling and pinch zoom alone elsewhere.
  function captureSwipe(grid, isDragging) {
    grid.addEventListener("touchmove", event => {
      if (event.cancelable && event.touches.length === 1 && isDragging()) event.preventDefault();
    }, { passive: false });
  }

  function connectBoard(grid, position, canPlay, play, explain) {
    gridKeys(grid, position);
    function previewRoute(button) {
      for (const piece of grid.querySelectorAll(".along, .target")) piece.classList.remove("along", "target");
      if (!button?.classList.contains("legal") || !canPlay()) return;
      for (const i of E.path(position(), Number(button.dataset.square))) tile(grid, i).classList.add("along");
      button.classList.add("target");
    }

    // Only capture gestures that start on the star. Swiping elsewhere on
    // a phone can still scroll the page, and a tap on any arrow still works.
    let drag, dragged = false;
    captureSwipe(grid, () => drag && dragged);
    function cancelDrag() {
      if (!drag) return;
      const { source, id } = drag;
      drag = null;
      if (source.hasPointerCapture(id)) source.releasePointerCapture(id);
      grid.classList.remove("dragging");
      previewRoute();
    }
    function dragTarget(event) {
      const button = document.elementFromPoint(event.clientX, event.clientY)?.closest("button");
      return grid.contains(button) && button.classList.contains("legal") ? button : null;
    }
    grid.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      dragged = false;
      const source = event.target.closest(".origin");
      if (!source || !canPlay()) return;
      drag = { source, id: event.pointerId };
      source.setPointerCapture(drag.id);
      grid.classList.add("dragging");
    });
    grid.addEventListener("pointermove", event => {
      if (event.pointerId !== drag?.id) return;
      const target = dragTarget(event);
      if (target) dragged = true;
      previewRoute(target);
    });
    grid.addEventListener("pointerup", event => {
      if (event.pointerId !== drag?.id) return;
      const target = dragTarget(event);
      cancelDrag();
      if (target && canPlay()) {
        dragged = true;
        play(Number(target.dataset.square));
      }
    });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      grid.addEventListener(type, event => {
        if (event.pointerId === drag?.id) cancelDrag();
      });
    }
    grid.addEventListener("pointerover", event => {
      if (event.pointerType === "mouse" && !drag) previewRoute(event.target);
    });
    grid.addEventListener("pointerleave", () => previewRoute());
    grid.addEventListener("focusin", event => previewRoute(event.target));
    grid.addEventListener("focusout", () => previewRoute());
    grid.addEventListener("click", event => {
      // Some browsers dispatch a click to the origin after pointer capture.
      if (event.detail && dragged) return;
      const button = event.target.closest("button");
      if (!button || !canPlay()) return;
      const p = position();
      const to = Number(button.dataset.square);
      if (button.classList.contains("legal")) {
        play(to);
      } else if (E.legalMoves(p).length) {
        const message = to === p.token ? "Choose an arrow to move the star." :
          p.cells[to] === "." ? "Black tiles are blocked." :
          p.cells[to] !== p.turn ? "Move on " + colours[p.turn].toLowerCase() + " tiles only." :
          "Follow the arrows in a straight line.";
        explain(message);
      }
    });
    return cancelDrag;
  }

  const cancelDrag = connectBoard(board, current, humanTurn, move, message => {
    clearTimeout(feedbackTimer);
    $("instruction").textContent = message;
    feedbackTimer = setTimeout(() => showTurn(E.legalMoves(current())), 2000);
  });

  // Try a hint or an alternative without writing to match history, progress
  // or storage. A player can keep moving while a harder reply is calculated.
  const trial = $("trial");
  const trialBoard = $("trial-board");
  const trialStep = $("trial-step");
  const trialLine = [];
  const trialPosition = () => trialLine.at(-1);
  let trialMove;
  const cancelTrialDrag = connectBoard(trialBoard, trialPosition, () => trial.open, tryMove,
    message => { $("trial-result").textContent = message; });

  async function showTrial() {
    cancelTrialDrag();
    const p = trialPosition();
    const previous = trialLine.at(-2);
    const legal = E.legalMoves(p);
    const side = legal.length ? p.turn : E.other(p.turn);
    const result = $("trial-result");
    paintBoard(trialBoard, p, previous, legal);
    $("trial-back").disabled = $("trial-reset").disabled = !previous;
    $("trial-last").textContent = previous ? (trialLine.length - 1) + ". " +
      E.coordinate(p, previous.token) + " → " + E.coordinate(p, p.token) : "Start";
    $("trial-status").className = side === "B" ? "blue" : "red";
    $("trial-status").textContent = colours[side] + (legal.length ? " to move" : " wins!");
    trialMove = undefined;
    trialStep.setAttribute("aria-disabled", "false");
    if (!legal.length) {
      result.textContent = colours[p.turn] + " has no moves left.";
      trialStep.textContent = "Done";
      return;
    }
    // The first arrow honours the selection made in Compare moves.
    let { options, to } = advice;
    if (previous) {
      result.textContent = "Looking ahead…";
      trialStep.textContent = "Thinking…";
      trialStep.setAttribute("aria-disabled", "true");
      options = await analyse(p);
      if (!trial.open || trialPosition() !== p || trialMove !== undefined) return;
      to = options[0].to;
    }
    const choice = options.find(move => move.to === to);
    const square = E.coordinate(p, to);
    const winner = colours[choice.win ? p.turn : E.other(p.turn)];
    markChoice(trialBoard, p, { to, options });
    result.textContent = choice.win === null ? "The result after " + square + " is uncertain." :
      choice.plies === 1 ? square + " wins immediately." :
      "After " + square + ", " + winner + " can force a win.";
    trialMove = to;
    trialStep.textContent = "Play " + square;
    trialStep.setAttribute("aria-disabled", "false");
  }

  function tryMove(to) {
    const next = E.play(trialPosition(), to);
    if (!next) return;
    trialLine.push(next);
    showTrial();
  }

  $("explore").addEventListener("click", () => {
    trialLine.length = 0;
    trialLine.push(current());
    makeBoard(trialBoard, current());
    openDialog("trial");
    showTrial();
  });
  trialStep.addEventListener("click", () => {
    if (trialStep.getAttribute("aria-disabled") === "true") return;
    if (trialMove === undefined) trial.close();
    else tryMove(trialMove);
  });
  $("trial-reset").addEventListener("click", () => { trialLine.length = 1; showTrial(); });
  $("trial-back").addEventListener("click", () => { trialLine.pop(); showTrial(); });
  trial.addEventListener("close", () => {
    if (trial.open) return;
    cancelTrialDrag();
    trialLine.length = 0;
    trialBoard.replaceChildren();
  });

  // Stagger the tile flips under the travelling star. The actual move is saved
  // first, so a reload, Undo or a jump in the history can interrupt the effect.
  function stopFlight() {
    $("token").replaceChildren();
    if (!flight) return;
    clearTimeout(flight);
    flight = null;
    $("board-area").classList.remove("moving");
    for (const animation of $("token").getAnimations()) animation.cancel();
    for (const ghost of board.querySelectorAll(".flip")) ghost.remove();
  }

  function celebrate() {
    if (reduced.matches || E.legalMoves(current()).length ||
        (match.mode === "solo" && current().turn === match.side)) return;
    for (let i = 0; i < 14; i++) {
      const spark = document.createElement("span");
      const angle = i * Math.PI / 7;
      const distance = i % 2 ? 780 : 570;
      spark.className = "spark";
      spark.style.setProperty("--x", Math.cos(angle) * distance + "%");
      spark.style.setProperty("--y", Math.sin(angle) * distance + "%");
      spark.style.animationDelay = i % 3 * 45 + "ms";
      spark.addEventListener("animationend", () => spark.remove(), { once: true });
      $("token").append(spark);
    }
  }

  function animateMove(from, to) {
    const route = E.path(from, to);
    tap();
    if (reduced.matches || !$("token").animate) return;
    cancelComputer();
    const flipTime = 260;
    const step = Math.min(124, 390 / Math.max(1, route.length - 1));
    const duration = flipTime + step * (route.length - 1);
    const direction = arrow(from, to);
    const axes = { north: "-1,0,0", south: "1,0,0", west: "0,-1,0", east: "0,1,0" };
    $("board-area").classList.add("moving");
    route.forEach((square, i) => {
      const ghost = document.createElement("span");
      const front = document.createElement("span");
      const back = document.createElement("span");
      front.className = "face " + faces[from.turn];
      back.className = "face dark";
      ghost.append(front, back);
      ghost.className = "flip";
      ghost.style.animationDelay = i * step + "ms";
      ghost.style.setProperty("--flip-duration", flipTime + "ms");
      ghost.style.setProperty("--axis", axes[direction]);
      tile(board, square).append(ghost);
    });
    const x = from.token % from.width - to % from.width;
    const y = Math.floor(from.token / from.width) - Math.floor(to / from.width);
    $("token").animate([
      { transform: "translate(" + x * 100 + "%," + y * 100 + "%)" },
      { transform: "translate(" + x * 50 + "%," + y * 50 + "%) rotate(12deg) scale(1.13)" },
      { transform: "translate(0,0)" }
    ], { duration, easing: "ease-in-out" });
    flight = setTimeout(() => {
      stopFlight();
      if (route.length > 1) tap();
      celebrate();
      scheduleComputer();
    }, duration + 30);
  }

  // A short filtered impact, generated locally and only after opting in.
  let audio;
  const sound = $("sound");
  function tap() {
    if (!audio || sound.getAttribute("aria-pressed") !== "true") return;
    const noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.095), audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * Math.exp(-6 * i / samples.length);
    const source = audio.createBufferSource();
    source.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1200;
    filter.Q.value = 3;
    source.connect(filter).connect(audio.destination);
    source.start();
  }
  sound.hidden = !window.AudioContext;
  sound.addEventListener("click", () => {
    try {
      audio ||= new AudioContext();
      audio.resume().catch(() => { sound.hidden = true; });
      const on = sound.getAttribute("aria-pressed") !== "true";
      sound.setAttribute("aria-pressed", String(on));
      sound.title = on ? "Turn sound off" : "Turn sound on";
      sound.querySelector("use").setAttribute("href", on ? "#i-sound" : "#i-mute");
      tap();
    } catch { sound.hidden = true; }
  });

  function openDialog(id) {
    cancelDrag();
    cancelComputer();
    $(id).showModal();
  }
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("close", scheduleComputer);
    for (const close of dialog.querySelectorAll("[data-close]")) {
      close.addEventListener("click", () => dialog.close());
    }
  }
  document.addEventListener("visibilitychange", scheduleComputer);
  function confirmReset(retry) {
    $("confirm-title").textContent = retry ? "Play from here?" : "Restart this board?";
    const removed = match.moves.length - cursor;
    $("confirm-info").textContent = retry ? "This removes the last " + (removed === 1 ? "move" : plural(removed)) +
      " and returns the star to " + E.coordinate(current(), current().token) + "." :
      "This clears the moves in your current game.";
    $("reset").textContent = retry ? "Play from here" : "Restart";
    $("reset").onclick = () => {
      $("confirm").close();
      if (retry) rewind(cursor);
      else {
        start(match);
        revealPosition();
      }
    };
    openDialog("confirm");
  }
  $("restart").addEventListener("click", () => confirmReset(false));
  $("retry-move").addEventListener("click", () => confirmReset(true));

  function practice(destination) {
    const opening = E.parse("*BBR");
    const p = destination ? E.play(opening, destination) : opening;
    const sample = $("practice");
    sample.replaceChildren();
    p.cells.forEach((face, i) => {
      const playable = !destination && face === "B";
      const item = document.createElement(playable ? "button" : "span");
      item.className = faces[face];
      if (i === p.token) item.classList.add("star");
      if (playable) {
        item.classList.add("east");
        item.setAttribute("aria-label", i === 1 ? "Stop after one tile" : "Move two tiles");
        item.addEventListener("click", () => practice(i));
      }
      sample.append(item);
    });
    $("retry").hidden = !destination;
    $("feedback").textContent = !destination ? "You’re Blue. Choose one of the two arrows." :
      E.legalMoves(p).length ? "Red can reach the sun on the right. Try stopping sooner." :
      "You win! The remaining blue tile blocks Red.";
    if (destination) $("retry").focus({ preventScroll: true });
  }
  $("retry").addEventListener("click", () => { practice(); $("practice").querySelector("button").focus(); });
  $("how").addEventListener("click", () => { practice(); openDialog("rules"); });

  const form = $("settings");
  let draft;
  function drawMiniature(preview, p) {
    preview.className = "mini";
    preview.setAttribute("aria-hidden", "true");
    preview.style.aspectRatio = p.width + "/" + p.height;
    preview.style.width = Math.min(100, 100 * p.width / p.height) + "%";
    preview.style.setProperty("--w", p.width);
    preview.replaceChildren(...p.cells.map((cell, i) => {
      const el = document.createElement("span");
      el.className = i === p.token ? "star dark" : faces[cell];
      return el;
    }));
  }

  $("browse").addEventListener("click", () => {
    const solo = draft.mode === "solo";
    const wins = progress();
    let won = 0;
    $("gallery").replaceChildren(...Array.from({ length: count(draft) }, (_, number) => {
      const { layout } = opening({ ...draft, number });
      const button = document.createElement("button");
      const mini = document.createElement("span");
      const label = "Board " + (number + 1);
      drawMiniature(mini, E.parse(layout));
      button.append(mini, text("span", label));
      if (number === draft.number) button.setAttribute("aria-current", "true");
      if (solo && Object.hasOwn(levels, wins[layout])) {
        won++;
        button.className = "won";
        button.title = "Best win on " + levels[wins[layout]];
        button.setAttribute("aria-label", label + ", " + button.title);
      }
      button.addEventListener("click", () => {
        draft.number = number;
        showPreview();
        $("collection").close();
      });
      return button;
    }));
    $("collection-title").textContent = draft.size + " × " + draft.size + " boards";
    $("progress").textContent = solo ? "Won " + won + " of " + count(draft) + " as " + colours[draft.side] +
      " in this browser. Wins with hints count too." : "Choose a starting position. Blue moves first.";
    openDialog("collection");
    $("gallery").querySelector("[aria-current]").scrollIntoView({ block: "nearest" });
  });

  function showPreview() {
    const solo = draft.mode === "solo";
    const { layout, turn } = opening(draft);
    const p = E.parse(layout, turn);
    $("solo").hidden = !solo;
    $("watch-options").hidden = draft.mode !== "watch";
    if (draft.custom) {
      for (const radio of form.elements.size) radio.checked = false;
    }
    $("custom").setAttribute("aria-pressed", String(!!draft.custom));
    $("prev-board").hidden = $("next-board").hidden = !!draft.custom;
    $("browse").disabled = !!draft.custom;
    $("board-number").textContent = draft.custom ? p.width + " × " + p.height + " custom board" :
      "Board " + (draft.number + 1) + " of " + count(draft);
    const won = solo && !draft.custom ? progress()[layout] : null;
    $("board-info").textContent = colours[turn] + " moves first. " +
      (draft.custom ? "Choose Custom to edit." : Object.hasOwn(levels, won) ? "Best win on " + levels[won] + "." :
        solo ? "Each board is winnable as " + colours[draft.side] + "." :
        draft.mode === "watch" ? "Pause or step through the game." : "Take turns on this device.");
    drawMiniature($("preview"), p);
  }

  $("new").addEventListener("click", () => {
    draft = { ...match };
    for (const key of ["mode", "side", "level", "size", "watchB", "watchR", "speed"]) {
      form.elements[key].value = draft[key];
    }
    showPreview();
    openDialog("setup");
  });
  form.addEventListener("change", event => {
    const { name, value } = event.target;
    if (name === "size") {
      draft.size = Number(value);
      draft.custom = null;
      draft.number = 0;
    } else {
      draft[name] = value;
      if (name === "mode") draft.number = 0;
    }
    showPreview();
  });
  function changeBoard(offset) {
    draft.number = (draft.number + offset + count(draft)) % count(draft);
    showPreview();
  }
  $("prev-board").addEventListener("click", () => changeBoard(-1));
  $("next-board").addEventListener("click", () => changeBoard(1));
  form.addEventListener("submit", event => {
    event.preventDefault();
    $("setup").close();
    start(draft);
    revealPosition();
  });

  const canvas = $("canvas");
  const edits = [];
  let design, stroke, tool = "B";

  function rememberDesign() {
    if (edits.length >= 100) edits.shift();
    edits.push({ ...design, cells: design.cells.slice() });
  }

  function loadDesign(p) {
    stroke = null;
    design = p;
    $("width").value = p.width;
    $("height").value = p.height;
    $("turn").value = p.turn;
    makeGrid(canvas, p);
    focusTile(canvas, p.token, false);
    paintDesign();
  }

  function paintDesign() {
    const p = design;
    canvas.style.setProperty("--ratio", p.width / p.height);
    canvas.querySelectorAll("button").forEach((button, i) => {
      button.className = "tile " + faces[p.cells[i]] + (i === p.token ? " star" : "");
      button.setAttribute("aria-label", E.coordinate(p, i) + ", " + (i === p.token ? "star" : colours[p.cells[i]]));
    });
    const legal = E.legalMoves(p).length;
    $("editor-message").textContent = legal ? colours[p.turn] + " starts with " + plural(legal) + "." :
      "Place a " + colours[p.turn].toLowerCase() + " tile next to the star.";
    $("use-board").disabled = !legal;
    $("undo-edit").disabled = !edits.length;
    $("clear").disabled = p.cells.every(face => face === ".");
  }
  function resizeDesign() {
    rememberDesign();
    const width = Number($("width").value);
    const height = Number($("height").value);
    const cells = Array(width * height).fill(".");
    for (let y = 0; y < Math.min(design.height, height); y++) {
      for (let x = 0; x < Math.min(design.width, width); x++) cells[y * width + x] = design.cells[y * design.width + x];
    }
    const x = Math.min(width - 1, design.token % design.width);
    const y = Math.min(height - 1, Math.floor(design.token / design.width));
    const token = y * width + x;
    cells[token] = ".";
    loadDesign({ cells, width, height, token, turn: design.turn });
  }
  for (const select of [$("width"), $("height")]) {
    for (let i = 3; i <= 9; i++) select.add(new Option(i, i));
    select.addEventListener("change", resizeDesign);
  }
  $("turn").addEventListener("change", () => {
    rememberDesign();
    design.turn = $("turn").value;
    paintDesign();
  });
  gridKeys(canvas, () => design);
  $("custom").addEventListener("click", () => {
    const { layout, turn } = opening(draft);
    edits.length = 0;
    loadDesign(E.parse(layout, turn));
    openDialog("editor");
  });
  $("palette").addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    tool = button.dataset.tool;
    for (const b of $("palette").children) b.setAttribute("aria-pressed", String(b === button));
  });

  // Interpolate across skipped squares during a fast brush stroke, keeping
  // the entire stroke as one edit. Moving the star is a separate tap.
  let painted = false;
  captureSwipe(canvas, () => stroke && painted);
  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    painted = false;
    const source = event.target.closest("button");
    if (!source || tool === "*") return;
    source.setPointerCapture(event.pointerId);
    stroke = { id: event.pointerId, last: Number(source.dataset.square), tool };
  });
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== stroke?.id) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("button");
    if (!canvas.contains(target)) {
      stroke.last = null;
      return;
    }
    const to = Number(target.dataset.square);
    if (stroke.last === to) return;
    const from = stroke.last ?? to;
    const w = design.width;
    const x = from % w, y = Math.floor(from / w);
    const dx = to % w - x, dy = Math.floor(to / w) - y;
    const steps = Math.max(1, Math.abs(dx), Math.abs(dy));
    for (let n = 0; n <= steps; n++) {
      const i = Math.round(y + dy * n / steps) * w + Math.round(x + dx * n / steps);
      if (i === design.token || design.cells[i] === stroke.tool) continue;
      if (!painted) rememberDesign();
      painted = true;
      design.cells[i] = stroke.tool;
    }
    stroke.last = to;
    paintDesign();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, event => {
      if (event.pointerId === stroke?.id) stroke = null;
    });
  }
  canvas.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || (event.detail && painted)) return;
    const i = Number(button.dataset.square);
    focusTile(canvas, i, false);
    if (tool === "*") {
      if (i === design.token) return;
      rememberDesign();
      design.token = i;
      design.cells[i] = ".";
    } else if (i === design.token) {
      $("editor-message").textContent = "Move the star before painting this tile.";
      return;
    } else if (design.cells[i] !== tool) {
      rememberDesign();
      design.cells[i] = tool;
    }
    paintDesign();
  });
  $("clear").addEventListener("click", () => {
    rememberDesign();
    design.cells.fill(".");
    paintDesign();
  });
  $("undo-edit").addEventListener("click", () => {
    if (edits.length) loadDesign(edits.pop());
  });
  for (const [dialog, button] of [["editor", "undo-edit"], ["trial", "trial-back"]]) {
    $(dialog).addEventListener("keydown", event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        $(button).click();
      }
    });
  }
  $("use-board").addEventListener("click", () => {
    const cells = design.cells.slice();
    cells[design.token] = "*";
    const rows = [];
    for (let i = 0; i < cells.length; i += design.width) rows.push(cells.slice(i, i + design.width).join(""));
    draft.custom = { layout: rows.join("/"), turn: design.turn };
    showPreview();
    $("editor").close();
  });

  start(defaults, restore(storage.load()));
})();
