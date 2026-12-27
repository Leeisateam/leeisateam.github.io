"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const source = fs.readFileSync(path.join(__dirname, "../assets/match-storage.js"), "utf8");

function setup() {
  const data = new Map(), tabs = [];
  const events = [];
  const key = "match";
  function tab() {
    let fail = false, reloads = 0;
    const element = () => ({
      textContent: "", hidden: false, disabled: false, children: [],
      classList: {toggle() {}},
      append(...children) { this.children.push(...children); },
      after(sibling) { this.sibling = sibling; },
      listeners: {},
      addEventListener(event, cb) { this.listeners[event] = cb; },
      click() { this.listeners.click?.(); },
      focus() {}
    });
    const note = element(), listeners = {};
    const localStorage = {
      getItem: key => data.get(key) ?? null,
      setItem(key, value) {
        if (fail) throw new Error("quota");
        const old = data.get(key) ?? null;
        data.set(key, value);
        if (old !== value) for (const other of tabs) {
          if (other.localStorage !== localStorage) {
            events.push(() => other.listeners.storage({key, storageArea: other.localStorage}));
          }
        }
      }
    };
    const window = {
      addEventListener(name, callback) { listeners[name] = callback; },
      location: {reload() { reloads++; }}
    };
    vm.runInNewContext(source, {window, document: {createElement: element}, localStorage});
    const store = window.matchStorage(key, note);
    const result = {note, store, listeners, localStorage,
      keep: note.sibling.children[0], reload: note.sibling.children[1],
      fail: () => { fail = true; }, reloads: () => reloads};
    tabs.push(result);
    return result;
  }
  return {tab, data, key, deliver: () => { while (events.length) events.shift()(); }};
}

test("same-tab play and existing saves remain compatible", () => {
  const s = setup(), a = s.tab();
  assert.equal(a.store.load(), null);
  a.store.save({moves: [1]});
  assert.equal(s.data.get(s.key), '{"moves":[1]}');
  a.store.save({moves: [1, 2]});
  assert.equal(s.data.get(s.key), '{"moves":[1,2]}');
  const b = s.tab();
  assert.equal(JSON.stringify(b.store.load()), '{"moves":[1,2]}');
  b.store.save({moves: [1, 2]}, true);
  assert.match(b.note.textContent, /restored/i);
  assert.equal(b.note.sibling.hidden, true);
});

test("stale saves are blocked even before a storage event is delivered", () => {
  const s = setup(), a = s.tab(), b = s.tab();
  a.store.load(); b.store.load();
  a.store.save({moves: [1]});
  b.store.save({moves: [2]});
  assert.equal(s.data.get(s.key), '{"moves":[1]}');
  assert.equal(b.note.sibling.hidden, false);
  s.deliver();
  b.store.save({moves: [2, 3]});
  assert.equal(s.data.get(s.key), '{"moves":[1]}');
  b.keep.click();
  assert.equal(s.data.get(s.key), '{"moves":[2,3]}');
  assert.equal(b.note.sibling.hidden, true);
  s.deliver();
  assert.equal(a.note.sibling.hidden, false);
  a.store.save({moves: [1, 4]});
  assert.equal(s.data.get(s.key), '{"moves":[2,3]}');
  a.reload.click();
  assert.equal(a.reloads(), 1);
});

test("unrelated storage changes do not disable autosave; quota failures preserve the saved copy", () => {
  const s = setup(), a = s.tab(), b = s.tab();
  a.store.load(); b.store.load();
  b.localStorage.setItem("records", "{}");
  s.deliver();
  assert.equal(a.note.sibling.hidden, true);
  a.store.save({moves: [1]});
  a.fail();
  a.store.save({moves: [1, 2]});
  assert.equal(s.data.get(s.key), '{"moves":[1]}');
  assert.match(a.note.textContent, /could not be saved/i);
});

test("resuming a cached tab checks for newer data", () => {
  const s = setup(), a = s.tab();
  a.store.load();
  s.data.set(s.key, '{"moves":[7]}');
  a.listeners.pageshow({persisted: true});
  assert.equal(a.note.sibling.hidden, false);
  a.store.save({moves: [5]});
  assert.equal(s.data.get(s.key), '{"moves":[7]}');
});
