// One locally saved match per game. Storage may be disabled or full.
(() => {
  "use strict";

  window.matchStorage = (key, note) => ({
    load() {
      try {
        return JSON.parse(localStorage.getItem(key));
      } catch {
        return null;
      }
    },
    save(match, restored = false) {
      let message;
      try {
        localStorage.setItem(key, JSON.stringify(match));
        message = restored ? "Saved match restored." : "Match saved in this browser.";
      } catch {
        // Do not offer an older, misleading snapshot if the new one failed.
        try { localStorage.removeItem(key); } catch { /* Storage is unavailable. */ }
        message = "Match could not be saved. Keep this tab open.";
      }
      if (note.textContent !== message) note.textContent = message;
    }
  });
})();
