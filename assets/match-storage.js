// One locally saved match per game. A stale tab may keep playing, but cannot
// replace another tab's save without an explicit choice.
(() => {
  "use strict";

  window.matchStorage = (key, note) => {
    let expected = null, latest, conflict = false;
    const actions = document.createElement("div");
    actions.className = "match-save-actions";
    actions.hidden = true;
    const keep = document.createElement("button");
    keep.type = "button";
    keep.className = "button";
    keep.textContent = "Save this tab instead";
    const reload = document.createElement("button");
    reload.type = "button";
    reload.className = "button";
    reload.textContent = "Reload saved match";
    actions.append(keep, reload);
    note.after(actions);

    function report(message) {
      if (note.textContent !== message) note.textContent = message;
      note.classList.toggle("match-save-conflict", conflict);
      actions.hidden = !conflict;
      keep.disabled = latest === undefined;
    }

    function changed() {
      conflict = true;
      report("The saved match changed in another tab. Progress here is not being saved. Choose which match to keep.");
    }

    function save(restored = false, overwrite = false) {
      try {
        // Check the actual storage value as well as listening for events:
        // the other tab's event may not have been delivered yet.
        if (!overwrite && (conflict || localStorage.getItem(key) !== expected)) {
          changed();
          return;
        }
        if (overwrite || latest !== expected) localStorage.setItem(key, latest);
        expected = latest;
        conflict = false;
        report(restored ? "Saved match restored." : "Match saved in this browser.");
      } catch {
        // A failed write must not delete another tab's save.
        report("Match could not be saved. Keep this tab open.");
      }
    }

    function check() {
      try {
        if (localStorage.getItem(key) !== expected) changed();
      } catch { /* Storage can be unavailable. */ }
    }

    window.addEventListener("storage", event => {
      if (event.key === key || event.key === null) {
        try {
          if (event.storageArea === localStorage) check();
        } catch { /* Storage can be unavailable. */ }
      }
    });
    window.addEventListener("pageshow", event => { if (event.persisted) check(); });
    keep.addEventListener("click", () => {
      if (latest === undefined) return;
      save(false, true);
      if (!conflict) {
        note.tabIndex = -1;
        note.focus();
      }
    });
    reload.addEventListener("click", () => window.location.reload());

    return {
      load() {
        try {
          expected = localStorage.getItem(key);
          return JSON.parse(expected);
        } catch {
          return null;
        }
      },
      save(match, restored = false) {
        try {
          latest = JSON.stringify(match);
          save(restored);
        } catch {
          latest = undefined;
          report("Match could not be saved. Keep this tab open.");
        }
      }
    };
  };
})();
