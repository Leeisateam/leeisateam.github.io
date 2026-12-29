// GitHub Pages resolves directory links to index.html automatically.
(() => {
  "use strict";

  // Also clean up old bookmarks and manually entered URLs. Both paths refer
  // to the same page, so no reload or extra history entry is necessary.
  if (location.protocol === "http:" || location.protocol === "https:") {
    const url = new URL(location.href);
    if (url.pathname.endsWith("/index.html")) {
      url.pathname = url.pathname.slice(0, -"index.html".length);
      try {
        history.replaceState(history.state, "", url.href);
      } catch {
        // If history is unavailable (e.g. in a sandbox), keep the loaded page.
      }
    }
    return;
  }

  // When browsing an extracted copy directly, file:// needs the filename.
  if (location.protocol !== "file:") return;

  for (const link of document.querySelectorAll("a[href]")) {
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("?")) continue;
    const url = new URL(href, document.baseURI);
    if (url.protocol === "file:" && url.pathname.endsWith("/")) {
      url.pathname += "index.html";
      link.href = url.href;
    }
  }
})();
