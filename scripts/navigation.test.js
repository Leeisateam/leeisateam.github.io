const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../assets/navigation.js"), "utf8");

function run(href, hrefs = [], { failHistory = false } = {}) {
  const links = hrefs.map(href => ({
    href,
    getAttribute: () => href,
  }));
  const location = new URL(href);
  const state = { previousState: true };
  const replacements = [];
  const history = {
    state,
    replaceState(nextState, title, nextUrl) {
      if (failHistory) throw new Error("History is unavailable");
      assert.equal(nextState, state);
      replacements.push(nextUrl);
    },
  };

  vm.runInNewContext(source, {
    URL,
    location,
    history,
    document: { baseURI: href, querySelectorAll: () => links },
  });
  return { replacements, links: links.map(link => link.href) };
}

test("HTTP(S) index URLs become directory URLs, preserving the query and fragment", () => {
  const cases = [
    ["https://leeisateam.github.io/index.html", "https://leeisateam.github.io/"],
    ["https://leeisateam.github.io/games/ice-tag/guide/index.html#rules",
      "https://leeisateam.github.io/games/ice-tag/guide/#rules"],
    ["https://leeisateam.github.io/problems/index.html?tags=Geometry#list",
      "https://leeisateam.github.io/problems/?tags=Geometry#list"],
    ["http://localhost:8000/games/crossing-lanes/index.html",
      "http://localhost:8000/games/crossing-lanes/"],
  ];
  for (const [original, clean] of cases) {
    assert.deepEqual(run(original).replacements, [clean]);
    assert.equal(new URL("asset.js", original).href, new URL("asset.js", clean).href);
  }
});

test("clean URLs, other filenames, and index.html in query or fragment stay unchanged", () => {
  for (const href of [
    "https://leeisateam.github.io/",
    "https://leeisateam.github.io/problems/4/?file=index.html#index.html",
    "https://leeisateam.github.io/not-index.html",
    "https://leeisateam.github.io/index.html/child/",
  ]) {
    const links = ["../", "guide/", "#rules", "https://example.com/"];
    assert.deepEqual(run(href, links), { replacements: [], links });
  }
});

test("failure to replace history does not prevent the page from loading", () => {
  assert.deepEqual(run("https://leeisateam.github.io/index.html", [],
    { failHistory: true }).replacements, []);
});

test("opening the extracted site directly still makes directory links navigate to files", () => {
  const links = ["../../", "guide/#rules", "?filter", "#rules", "game.js", "https://example.com/"];
  assert.deepEqual(run("file:///site/games/ice-tag/index.html", links), {
    replacements: [],
    links: ["file:///site/index.html", "file:///site/games/ice-tag/guide/index.html#rules",
      "?filter", "#rules", "game.js", "https://example.com/"],
  });
});
