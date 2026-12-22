(() => {
  "use strict";

  function typeset(container) {
    if (!window.katex) return;
    for (const math of container.querySelectorAll("math")) {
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

  // Wide equations and tables can be scrolled by keyboard without adding a
  // tab stop for every equation that already fits on screen.
  const scrollAreas = document.querySelectorAll(".problem-reading .proof-scroll");
  function updateScrollArea(area) {
    const overflows = area.clientWidth > 0 && area.scrollWidth > area.clientWidth + 1;
    if (overflows) {
      area.tabIndex = 0;
      if (!area.hasAttribute("aria-label")) {
        area.setAttribute("role", "region");
        area.setAttribute("aria-label", area.querySelector("table") ? "Scrollable table" : "Scrollable equation");
      }
    } else {
      area.removeAttribute("tabindex");
    }
  }

  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(entries => {
      for (const { target } of entries) updateScrollArea(target);
    });
    for (const area of scrollAreas) observer.observe(area);
    document.fonts?.addEventListener("loadingdone", () => scrollAreas.forEach(updateScrollArea));
  }
})();
