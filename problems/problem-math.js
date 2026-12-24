(() => {
  "use strict";

  // Catalogue links carry the filters into the problem's URL. Preserve
  // those filters on both ways back to the catalogue, even in a new tab.
  const params = new URLSearchParams();
  const incoming = new URLSearchParams(location.search);
  for (const key of ["q", "tag", "min", "max", "sort", "order"]) {
    for (const value of incoming.getAll(key)) params.append(key, value);
  }
  if (params.size) {
    for (const link of document.querySelectorAll(".problem-back, .tabs .tab[aria-current=location]")) {
      const target = new URL(link.href);
      target.search = params.toString();
      link.href = target.href;
    }
  }

  function typeset(container) {
    if (!window.katex) return;
    for (const math of container.querySelectorAll("math")) {
      if (math.closest(".katex")) continue; // Imported pages are already typeset.
      const source = math.querySelector('annotation[encoding="application/x-tex"]')?.textContent.trim();
      if (!source) continue;

      const output = document.createElement("span");
      try {
        window.katex.render(source, output, {
          displayMode: math.getAttribute("display") === "block",
          output: "htmlAndMathml",
          strict: "ignore",
          trust: false,
        });
        math.replaceWith(output);
      } catch (error) {
        // Leave the original, readable MathML in place for unsupported TeX.
        if (!(error instanceof window.katex.ParseError)) throw error;
      }
    }
  }

  for (const statement of document.querySelectorAll(".problem-statement")) {
    typeset(statement);
  }
  for (const disclosure of document.querySelectorAll(".problem-disclosure")) {
    const renderWhenOpen = () => {
      if (!disclosure.open) return;
      typeset(disclosure.querySelector(".problem-disclosure-body"));
      disclosure.removeEventListener("toggle", renderWhenOpen);
    };
    disclosure.addEventListener("toggle", renderWhenOpen);
    renderWhenOpen();
  }

  // Only overflowing equations need a hint or a keyboard tab stop.
  // A sibling hint cannot be scrolled away with the mathematical notation.
  const scrollAreas = [...document.querySelectorAll(".problem-reading .proof-scroll")];
  const hints = new Map();
  for (const area of scrollAreas) {
    if (area.querySelector("table")) continue;
    const hint = document.createElement("span");
    hint.className = "proof-scroll-hint";
    hint.textContent = "Scroll horizontally ↔";
    hint.setAttribute("aria-hidden", "true");
    hint.hidden = true;
    area.after(hint);
    hints.set(area, hint);
  }

  function updateScrollArea(area) {
    const overflows = area.clientWidth > 0 && area.scrollWidth > area.clientWidth + 1;
    if (hints.has(area)) hints.get(area).hidden = !overflows;
    if (overflows) {
      area.tabIndex = 0;
      area.setAttribute("role", "region");
      area.setAttribute("aria-label", hints.has(area) ? "Scrollable equation" : "Scrollable table");
    } else {
      area.removeAttribute("tabindex");
      area.removeAttribute("role");
      area.removeAttribute("aria-label");
    }
  }

  const updateAll = () => scrollAreas.forEach(updateScrollArea);
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(entries => {
      for (const { target } of entries) updateScrollArea(target);
    });
    for (const area of scrollAreas) observer.observe(area);
  }
  window.addEventListener("resize", updateAll);
  for (const disclosure of document.querySelectorAll(".problem-disclosure")) {
    disclosure.addEventListener("toggle", updateAll);
  }
  document.fonts?.ready.then(updateAll);
  document.fonts?.addEventListener("loadingdone", updateAll);
  updateAll();
})();
