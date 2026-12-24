// GitHub Pages resolves directory links to index.html automatically.
// When browsing an extracted copy directly, file:// needs the filename.
(() => {
  "use strict";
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
