(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const canvas = get("board"), ctx = canvas.getContext("2d");
  const piece = get("piece"), size = get("size"), position = get("position");
  const examples = document.querySelectorAll("[data-example]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const names = { king: "King", knight: "Knight", four: "Four-way" };
  const graphs = {};
  const results = {};
  let n, path, turns, time, frame, batch;
  const x = i => i % n;
  const y = i => Math.floor(i / n);
  const last = () => path.length - 1;

  function drawBoard() {
    ctx.setTransform(canvas.width / n, 0, 0, -canvas.height / n, 0, canvas.height);
    for (let i = 0; i < n * n; i++) {
      ctx.fillStyle = i % 2 ? "#294a62" : "#19354a";
      ctx.fillRect(x(i), y(i), 1, 1);
    }
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.save();
    ctx.translate(n / 2, n / 2);
    ctx.fillStyle = "#573d48";
    ctx.strokeStyle = "#ff9c8c";
    ctx.lineWidth = .035;
    ctx.beginPath();
    ctx.roundRect(-.47, -.47, .94, .94, .12);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = .1;
    ctx.beginPath();
    ctx.moveTo(-.18, -.18);
    ctx.lineTo(.18, .18);
    ctx.moveTo(-.18, .18);
    ctx.lineTo(.18, -.18);
    ctx.stroke();
    ctx.restore();
  }

  function segment(i, fraction) {
    const a = path[i], b = path[i + 1];
    const dx = x(b) - x(a), dy = y(b) - y(a);
    const length = Math.hypot(dx, dy);
    const change = turns[i + 1] - turns[i];
    const color = change > 0 ? "#8ce1bd" : change < 0 ? "#ffb16d" : "#c2d4e0";
    ctx.save();
    ctx.translate(x(a) + .5, y(a) + .5);
    ctx.rotate(Math.atan2(dy, dx));
    // Leave the joint clear so consecutive moves form one continuous line.
    if (length * fraction > .09) {
      ctx.beginPath();
      ctx.moveTo(.09, 0);
      ctx.lineTo(length * fraction, 0);
      ctx.strokeStyle = "#0b1f30";
      ctx.lineWidth = .14;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length * fraction, 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = .085;
    ctx.stroke();
    // The 3 × 3 knight circuit crosses itself at every edge midpoint.
    // Each edge has one corner endpoint with space for an arrow nearby.
    const star = n === 3 && piece.value === "knight";
    const arrow = star ? (a % 2 === 0 ? .25 : .75) : .5;
    if (fraction * length >= arrow * length + .16) {
      ctx.translate(arrow * length, 0);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(.16, 0);
      ctx.lineTo(-.1, .14);
      ctx.lineTo(-.06, 0);
      ctx.lineTo(-.1, -.14);
      ctx.fill();
    }
    ctx.restore();
  }

  // Incrementally draw completed edges. Only the moving edge needs a fresh
  // overlay. Seeking backwards reconstructs the trail up to the chosen move.
  const trail = document.createElement("canvas");
  trail.width = canvas.width;
  trail.height = canvas.height;
  const saved = trail.getContext("2d");
  let painted = -1;

  function render(t) {
    time = t;
    const i = Math.floor(t), fraction = t - i;
    if (painted < 0 || i < painted) {
      drawBoard();
      painted = 0;
      saved.drawImage(canvas, 0, 0);
    } else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(trail, 0, 0);
      ctx.setTransform(canvas.width / n, 0, 0, -canvas.height / n, 0, canvas.height);
    }
    if (painted < i) {
      for (; painted < i; painted++) segment(painted, 1);
      saved.drawImage(canvas, 0, 0);
    }
    const a = path[i], b = path[Math.min(i + 1, last())];
    const dx = (x(b) - x(a)) * fraction, dy = (y(b) - y(a)) * fraction;
    if (fraction) segment(i, fraction);
    ctx.beginPath();
    ctx.arc(.5, .5, .26, 0, 2 * Math.PI);
    ctx.fillStyle = "#f6f3e8";
    ctx.fill();
    ctx.save();
    ctx.translate(.5, .5);
    ctx.scale(1, -1);
    ctx.fillStyle = "#0c1d2a";
    ctx.font = "bold .36px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("S", 0, .13);
    ctx.restore();

    const token = get("token");
    token.style.left = (x(a) + .5 + dx) * 100 / n + "%";
    token.style.top = 100 - (y(a) + .5 + dy) * 100 / n + "%";
    const m = (n - 1) / 2;
    const value = turns[i] + Winding.turn(x(a) - m, y(a) - m, dx, dy);
    const complete = i === last();
    const signed = complete ? Math.round(value) : Math.round(value * 100) / 100;
    const label = (signed > 0 ? "+" : "") + signed;
    get("turns").textContent = label;
    get("laps").textContent = complete ? Math.abs(signed) : "—";
    get("move").textContent = i;
    position.value = i;
    position.setAttribute("aria-valuetext", "Move " + i + " of " + last() + ", " + label + " turns");
    canvas.setAttribute("aria-label", names[piece.value] + " on a " + n + " by " + n +
      " board. Move " + i + ", column " + (x(a) + 1) + ", row " + (y(a) + 1) +
      " from the bottom left. Signed turns: " + label + ".");
    get("play").textContent = frame ? "Pause" : complete ? "Replay" : "Play";
    get("step").textContent = complete ? "Reset" : "Step";
    if (complete) get("result").textContent = "Returned after " + last() + " moves. Net laps: " + Math.abs(signed);
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function play() {
    if (frame) {
      pause();
      render(Math.floor(time));
      return;
    }
    const start = performance.now(), from = time === last() ? 0 : time;
    const ms = Math.min(420, 16000 / last());
    function tick(now) {
      let t = Math.min(last(), from + Math.max(0, now - start) / ms);
      if (reduced.matches) t = Math.floor(t);
      frame = t === last() ? 0 : requestAnimationFrame(tick);
      render(t);
    }
    frame = requestAnimationFrame(tick);
  }

  function load(example, animate = !reduced.matches) {
    pause();
    if (example) {
      const preset = Winding.examples[example];
      size.value = preset.n;
      piece.value = preset.piece;
      path = preset.path;
    }
    if (n !== Number(size.value)) {
      n = Number(size.value);
      for (const key of Object.keys(names)) {
        graphs[key] = Winding.graph(n, key);
        results[key] = { count: 0, sum: 0, positive: 0 };
      }
      startBatch();
    }
    const key = piece.value;
    for (const name of Object.keys(names)) {
      get(name).setAttribute("visibility", name === key ? "visible" : "hidden");
    }
    get("token").style.width = 78 / n + "%";
    get("path-name").textContent = "Random walk";
    for (const button of examples) {
      const active = example === button.dataset.example;
      button.setAttribute("aria-pressed", active);
      if (active) get("path-name").textContent = button.textContent;
    }
    if (!example) {
      path = [0];
      Winding.sample(graphs[key], path);
    }
    turns = [0];
    for (let i = 0; i < last(); i++) {
      const edge = graphs[key][path[i]].find(e => e.to === path[i + 1]);
      turns.push(turns[i] + edge.delta);
    }
    get("length").textContent = last() + " moves";
    position.max = last();
    painted = -1;
    get("result").textContent = "";
    render(animate ? 0 : last());
    if (animate) play();
    updateTable();
  }

  function updateTable() {
    for (const [key, data] of Object.entries(results)) {
      const row = get("row-" + key);
      row.classList.toggle("active", key === piece.value);
      const bar = row.querySelector("span");
      const percent = data.count ? 100 * data.positive / data.count : 0;
      bar.style.setProperty("--percent", percent + "%");
      bar.textContent = data.count ? percent.toFixed(1) + "%" : "—";
      row.cells[2].textContent = data.count ? (data.sum / data.count).toFixed(3) : "—";
    }
  }

  function startBatch() {
    clearTimeout(batch);
    get("more").disabled = true;
    get("sample").textContent = "Simulating 1,000 new walks per piece…";
    let remaining = 1000;
    function chunk() {
      const stop = performance.now() + 10;
      do {
        for (const [key, data] of Object.entries(results)) {
          const laps = Math.abs(Winding.sample(graphs[key]));
          data.count++;
          data.sum += laps;
          if (laps) data.positive++;
        }
        remaining--;
      } while (remaining && performance.now() < stop);
      updateTable();
      if (remaining) {
        batch = setTimeout(chunk, 0);
      } else {
        get("more").disabled = false;
        get("sample").textContent = "Estimates from " + results.king.count.toLocaleString("en-US") +
          " walks per piece on a " + n + " × " + n + " board.";
      }
    }
    batch = setTimeout(chunk, 0);
  }

  for (const [key, name] of Object.entries(names)) {
    const row = get("stats").insertRow();
    row.id = "row-" + key;
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = name;
    row.append(heading);
    row.insertCell().append(document.createElement("span"));
    row.insertCell();
  }
  get("play").onclick = play;
  get("step").onclick = () => {
    pause();
    render(time === last() ? 0 : Math.floor(time) + 1);
  };
  position.oninput = () => {
    pause();
    render(Number(position.value));
  };
  get("random").onclick = size.onchange = piece.onchange = () => load();
  for (const button of examples) {
    button.onclick = () => load(button.dataset.example);
  }
  get("more").onclick = startBatch;
  load("lap", false);
})();
