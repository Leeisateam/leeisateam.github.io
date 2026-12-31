(() => {
  "use strict";

  const form = document.getElementById("problem-filters");
  const search = document.getElementById("problem-search");
  const tagPicker = document.getElementById("problem-tag-picker");
  const tagLabel = document.getElementById("problem-tag-label");
  const tagOptions = document.getElementById("problem-tag-options");
  const minimum = document.getElementById("difficulty-min");
  const maximum = document.getElementById("difficulty-max");
  const rangeStart = Number(minimum.min);
  const rangeEnd = Number(maximum.max);
  const rangeStep = Number(minimum.step);
  const slider = document.getElementById("difficulty-slider");
  const rail = document.getElementById("difficulty-rail");
  const values = document.getElementById("difficulty-values");
  const rows = document.getElementById("problem-rows");
  const count = document.getElementById("problem-count");
  const empty = document.getElementById("problem-empty");
  const sortButtons = document.querySelectorAll("[data-sort]");
  const share = document.getElementById("share-filters");
  const shareStatus = document.getElementById("filter-share-status");
  const filterKey = "leeisateam.problem-filters.v1";
  const filterNames = ["q", "tag", "min", "max", "sort", "order"];
  const favouritePrefix = "play-and-proof.problem-favourite.";

  // Keep the original query in shared links. Normalize only for matching.
  function searchWords(text) {
    return text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "")
      .match(/#[0-9]+|[\p{L}\p{N}]+/gu) ?? [];
  }

  const problems = Array.from(rows.querySelectorAll("[data-problem-id]"), (row) => {
    const link = row.querySelector("th a");
    const title = link.textContent.trim();
    const tags = Array.from(row.querySelectorAll(".problem-tags li"), (tag) => tag.textContent.trim());
    const button = row.querySelector(".problem-favourite");
    button.setAttribute("aria-label", `Favourite ${title}`);
    return {
      row,
      link,
      id: Number(row.dataset.problemId),
      title,
      tags,
      difficulty: Number(row.querySelector("td.difficulty-column").textContent),
      searchText: searchWords([title, ...tags].join(" ")).join(" "),
      favouriteKey: favouritePrefix + row.dataset.problemId,
      button,
      favourite: false,
    };
  });

  const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
  const tags = [...new Set(problems.flatMap((problem) => problem.tags))].sort(collator.compare);
  const tagInputs = tags.map((tag) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = tag;
    label.append(input, tag);
    tagOptions.append(label);
    return input;
  });

  let sortColumn = "difficulty";
  let descending = false;
  const compare = {
    title: (a, b) => collator.compare(a.title, b.title),
    difficulty: (a, b) => a.difficulty - b.difficulty,
    favourite: (a, b) => Number(a.favourite) - Number(b.favourite),
  };

  // Persist filters in this catalogue history entry and this tab, rather
  // than attaching arbitrary search text to every problem link or URL.
  function filterParams() {
    const params = new URLSearchParams();
    if (search.value.trim()) params.set("q", search.value.trim());
    for (const input of tagInputs) if (input.checked) params.append("tag", input.value);
    if (minimum.valueAsNumber !== rangeStart) params.set("min", minimum.value);
    if (maximum.valueAsNumber !== rangeEnd) params.set("max", maximum.value);
    if (sortColumn !== "difficulty" || descending) params.set("sort", sortColumn);
    if (descending) params.set("order", "desc");
    return params;
  }

  function saveFilters() {
    shareStatus.hidden = true;
    const value = filterParams().toString();
    try { sessionStorage.setItem(filterKey, value); } catch { /* Storage may be blocked. */ }
    const url = new URL(location.href);
    for (const name of filterNames) url.searchParams.delete(name);
    try {
      history.replaceState({...history.state, problemFilters: value}, "", url);
    } catch { /* Restricted local preview. */ }
  }

  share.addEventListener("click", async () => {
    const params = filterParams();
    // An explicit parameter also distinguishes a shared unfiltered list
    // from a return visit that should restore the tab's last filters.
    if (!params.size) params.set("sort", "difficulty");
    const url = new URL("https://leeisateam.github.io/problems/");
    url.search = params.toString();
    try {
      await navigator.clipboard.writeText(url.href);
      shareStatus.textContent = "Filter link copied.";
      shareStatus.hidden = false;
    } catch {
      // Clipboard access can be denied, notably in local file previews.
      window.prompt("Copy this filter link:", url.href);
    }
  });

  function readFilters() {
    let params = new URLSearchParams(location.search);
    if (!filterNames.some(name => params.has(name))) {
      let saved = history.state?.problemFilters;
      if (typeof saved !== "string") {
        try { saved = sessionStorage.getItem(filterKey); } catch { /* Storage may be blocked. */ }
      }
      params = new URLSearchParams(typeof saved === "string" ? saved : "");
    }
    search.value = params.get("q") ?? "";
    const selected = new Set(params.getAll("tag"));
    for (const input of tagInputs) input.checked = selected.has(input.value);
    const rating = (key, fallback) => {
      const value = params.get(key);
      if (value === null || !/^\d+$/.test(value)) return fallback;
      return Math.max(rangeStart, Math.min(rangeEnd,
        rangeStart + Math.round((Number(value) - rangeStart) / rangeStep) * rangeStep));
    };
    const low = rating("min", rangeStart), high = rating("max", rangeEnd);
    minimum.value = Math.min(low, high);
    maximum.value = Math.max(low, high);
    const sort = params.get("sort");
    sortColumn = Object.hasOwn(compare, sort) ? sort : "difficulty";
    descending = params.get("order") === "desc";
    sortProblems();
    updateFilters();
  }

  function sortProblems() {
    const focusedButton = document.activeElement;
    const direction = descending ? -1 : 1;
    problems.sort((a, b) => direction * compare[sortColumn](a, b) || a.id - b.id);
    for (const problem of problems) rows.insertBefore(problem.row, empty);
    if (rows.contains(focusedButton)) focusedButton.focus({ preventScroll: true });

    for (const button of sortButtons) {
      const heading = button.closest("th");
      if (button.dataset.sort === sortColumn) {
        heading.setAttribute("aria-sort", descending ? "descending" : "ascending");
      } else {
        heading.removeAttribute("aria-sort");
      }
    }
  }

  for (const button of sortButtons) {
    button.addEventListener("click", () => {
      const column = button.dataset.sort;
      descending = sortColumn === column ? !descending : column === "favourite";
      sortColumn = column;
      sortProblems();
      saveFilters();
    });
    button.disabled = false;
  }

  function updateFilters() {
    const low = minimum.valueAsNumber;
    const high = maximum.valueAsNumber;
    const minRating = low === rangeStart ? -Infinity : low;
    const maxRating = high === rangeEnd ? Infinity : high;
    const highLabel = high === rangeEnd ? `${rangeEnd}+` : high;

    values.textContent = `${low} – ${highLabel}`;
    minimum.setAttribute("aria-valuetext", low === rangeStart ? `${rangeStart} and below` : low);
    maximum.setAttribute("aria-valuetext", high === rangeEnd ? `${rangeEnd} and above` : high);
    rail.style.setProperty("--range-low", `${100 * (low - rangeStart) / (rangeEnd - rangeStart)}%`);
    rail.style.setProperty("--range-high", `${100 * (high - rangeStart) / (rangeEnd - rangeStart)}%`);

    const terms = searchWords(search.value);
    const selectedTags = tagInputs.filter((input) => input.checked).map((input) => input.value);
    tagLabel.textContent = selectedTags.length ? `Tags (${selectedTags.length})` : "Tags";

    let visible = 0;
    for (const problem of problems) {
      const matches = problem.difficulty >= minRating && problem.difficulty <= maxRating &&
        terms.every((term) => term.startsWith("#")
          ? term === `#${problem.id}`
          : problem.searchText.includes(term)) &&
        selectedTags.every((tag) => problem.tags.includes(tag));
      problem.row.hidden = !matches;
      if (matches) visible += 1;
    }
    empty.hidden = visible > 0;
    const countText = `${visible} ${visible === 1 ? "problem" : "problems"}`;
    if (count.textContent !== countText) count.textContent = countText;
    saveFilters();
  }

  form.addEventListener("input", (event) => {
    if (minimum.valueAsNumber > maximum.valueAsNumber) {
      if (event.target === minimum) minimum.value = maximum.value;
      else maximum.value = minimum.value;
    }
    updateFilters();
  });
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("reset", () => {
    tagPicker.open = false;
    requestAnimationFrame(updateFilters);
  });

  document.addEventListener("click", (event) => {
    if (!tagPicker.contains(event.target)) tagPicker.open = false;
  });
  tagPicker.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && tagPicker.open) {
      tagPicker.open = false;
      tagPicker.querySelector("summary").focus();
    }
  });

  // Keep the native ranges for keyboard input. A shared pointer track lets
  // either thumb move away from the other when they are on the same rating.
  let activeRange;
  function moveThumb(event) {
    const { left, width } = rail.getBoundingClientRect();
    const position = Math.max(0, Math.min(1, (event.clientX - left) / width));
    const rating = rangeStart + Math.round(position * (rangeEnd - rangeStart) / rangeStep) * rangeStep;
    const low = minimum.valueAsNumber;
    const high = maximum.valueAsNumber;
    if (!activeRange) {
      if (low === high && rating === low) return;
      activeRange = rating < (low + high) / 2 ? minimum : maximum;
      if (event.pointerType === "mouse") activeRange.focus({ preventScroll: true });
    }
    const value = activeRange === minimum ? Math.min(rating, high) : Math.max(rating, low);
    if (activeRange.valueAsNumber !== value) {
      activeRange.value = value;
      updateFilters();
    }
  }

  slider.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    if (event.pointerType === "mouse") {
      event.preventDefault();
      slider.setPointerCapture(event.pointerId);
    }
    activeRange = null;
    moveThumb(event);
  });
  slider.addEventListener("pointermove", (event) => {
    if (slider.hasPointerCapture(event.pointerId)) moveThumb(event);
  });

  function showFavourite(problem) {
    problem.button.setAttribute("aria-pressed", problem.favourite);
    problem.button.title = problem.favourite ? "Remove from favourites" : "Add to favourites";
    problem.button.firstElementChild.textContent = problem.favourite ? "♥" : "♡";
  }

  for (const problem of problems) {
    try {
      problem.favourite = localStorage.getItem(problem.favouriteKey) === "1";
    } catch {
      // The toggle still works for this visit if browser storage is unavailable.
    }
    showFavourite(problem);
    problem.button.hidden = false;
    problem.button.addEventListener("click", () => {
      problem.favourite = !problem.favourite;
      try {
        if (problem.favourite) localStorage.setItem(problem.favouriteKey, "1");
        else localStorage.removeItem(problem.favouriteKey);
      } catch {
        // Keep the in-page selection if the browser refuses the write.
      }
      showFavourite(problem);
      if (sortColumn === "favourite") sortProblems();
    });
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== null && !event.key.startsWith(favouritePrefix)) return;
    for (const problem of problems) {
      if (event.key === null || event.key === problem.favouriteKey) {
        problem.favourite = event.newValue === "1";
        showFavourite(problem);
      }
    }
    if (sortColumn === "favourite") sortProblems();
  });

  window.addEventListener("popstate", readFilters);
  window.addEventListener("pageshow", event => { if (event.persisted) readFilters(); });
  readFilters();
  form.hidden = false;
  count.hidden = false;
})();
