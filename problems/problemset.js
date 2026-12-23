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
  const favouritePrefix = "play-and-proof.problem-favourite.";

  const problems = Array.from(rows.querySelectorAll("[data-problem-id]"), (row) => {
    const link = row.querySelector("th a");
    const title = link.textContent.trim();
    const tags = Array.from(row.querySelectorAll(".problem-tags li"), (tag) => tag.textContent.trim());
    const button = row.querySelector(".problem-favourite");
    // A directory URL works on Pages. A file URL needs the index filename.
    if (location.protocol === "file:") link.href += "index.html";
    button.setAttribute("aria-label", `Favourite ${title}`);
    return {
      row,
      id: Number(row.dataset.problemId),
      title,
      tags,
      difficulty: Number(row.querySelector("td.difficulty-column").textContent),
      searchText: [title, ...tags].join(" ").toLowerCase(),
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

    const query = search.value.trim().toLowerCase();
    const selectedTags = tagInputs.filter((input) => input.checked).map((input) => input.value);
    tagLabel.textContent = selectedTags.length ? `Tags (${selectedTags.length})` : "Tags";

    let visible = 0;
    for (const problem of problems) {
      const matches = problem.difficulty >= minRating && problem.difficulty <= maxRating &&
        problem.searchText.includes(query) && selectedTags.every((tag) => problem.tags.includes(tag));
      problem.row.hidden = !matches;
      if (matches) visible += 1;
    }
    empty.hidden = visible > 0;
    const countText = `${visible} ${visible === 1 ? "problem" : "problems"}`;
    if (count.textContent !== countText) count.textContent = countText;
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

  sortProblems();
  updateFilters();
  form.hidden = false;
  count.hidden = false;
})();
