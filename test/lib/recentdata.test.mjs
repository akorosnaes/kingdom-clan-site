import { test } from "node:test";
import assert from "node:assert/strict";
import { collect, due, merge, publicView, toRow } from "../../netlify/lib/recentdata.mjs";

const item = (t, name, id, extra = {}) => ({ date_unix: t, name, id, notable_item: false, ...extra });
const json = body => ({ ok: true, status: 200, json: async () => body });

// A fake Temple: the group feed, the member list and each member's own list.
function temple({ group = [], members = ["Alice", "Bob"], players = {}, fail = new Set() } = {}){
  const calls = [];
  const fetchFn = async url => {
    calls.push(url);
    if (url.includes("group_recent_items")) return json({ data: Object.fromEntries(group.map((x, i) => [i, x])) });
    if (url.includes("groupmembers")) return json(members);
    const p = decodeURIComponent(url.match(/player=([^&]+)/)[1]);
    if (fail.has(p)) return { ok: false, status: 500, json: async () => ({}) };
    if (!players[p]) return json({ error: { Code: 402, Message: "Player not found" } });
    return json({ data: Object.fromEntries(players[p].map((x, i) => [i, x])) });
  };
  return { fetchFn, calls };
}
const memStore = () => { let v = null; return { load: async () => v && structuredClone(v), save: async x => { v = structuredClone(x); }, get: () => v }; };

test("rows take the player from the item, or from the list they came from", () => {
  assert.deepEqual(toRow(item(100, "Twisted bow", 20997, { player: "alice", player_name_with_capitalization: "Alice", notable_item: true })), [100, "Alice", 20997, "Twisted bow", 1]);
  assert.deepEqual(toRow(item(100, "Monocle", 12353), "Bob"), [100, "Bob", 12353, "Monocle", 0]);
  assert.equal(toRow({ date: "2026-12-17 15:46:14", name: "x", id: 1 }, "A")[0], 1797522374);
});

test("merge adds only new drops, keeps newest first, and never drops old ones", () => {
  const items = [[200, "Alice", 1, "A", 0]];
  assert.equal(merge(items, [[200, "alice", 1, "A", 0], [300, "Bob", 2, "B", 1], [100, "Bob", 3, "C", 0]]), 2);
  assert.deepEqual(items.map(r => r[0]), [300, 200, 100]);
  assert.equal(merge(items, []), 0);
  assert.equal(items.length, 3);
});

test("the group feed's capitalisation and notable flag win over a player list's", () => {
  const items = [[200, "a ug", 1, "A", 0]];
  merge(items, [[200, "A Ug", 1, "A", 1]]);
  assert.deepEqual(items, [[200, "A Ug", 1, "A", 1]]);
});

test("backfill walks the members within a request budget per run (group feed and member list count too), then later runs only pull the group feed", async () => {
  const t = temple({ members: ["Alice", "Bob", "Cara"], group: [item(500, "New", 9, { player: "Bob" })],
    players: { Alice: [item(100, "Old", 1)], Bob: [item(500, "New", 9), item(50, "Older", 2)], Cara: [] } });
  const s = memStore();
  let r = await collect({ fetchFn: t.fetchFn, load: s.load, save: s.save, gap: 0, batch: 4, now: 0 });
  assert.deepEqual(r.backfill, { done: false, next: 2, of: 3 });
  r = await collect({ fetchFn: t.fetchFn, load: s.load, save: s.save, gap: 0, batch: 4, now: 1000 });
  assert.equal(r.backfill.done, true);
  assert.deepEqual(s.get().items, [[500, "Bob", 9, "New", 0], [100, "Alice", 1, "Old", 0], [50, "Bob", 2, "Older", 0]]);
  // Once the backfill is done, nothing is due until a day after the last group pull; then that's the only request.
  assert.equal(due(s.get(), 2000), false);
  const nextDay = 21 * 3600 * 1000;
  assert.equal(due(s.get(), nextDay), true);
  t.calls.length = 0;
  await collect({ fetchFn: t.fetchFn, load: s.load, save: s.save, gap: 0, now: nextDay });
  assert.equal(t.calls.length, 1);
  assert.match(t.calls[0], /group_recent_items/);
});

test("the group feed is pulled once a day, not on every backfill run", async () => {
  const t = temple({ members: ["Alice", "Bob"], players: { Alice: [], Bob: [] } });
  const s = memStore();
  await collect({ fetchFn: t.fetchFn, load: s.load, save: s.save, gap: 0, batch: 1, now: 0 });
  await collect({ fetchFn: t.fetchFn, load: s.load, save: s.save, gap: 0, batch: 1, now: 300000 });
  assert.equal(t.calls.filter(u => u.includes("group_recent_items")).length, 1);
  assert.equal(due(null), true);
});

test("a member whose request fails is tried again on a later run, up to 3 times", async () => {
  const t = temple({ members: ["Alice"], fail: new Set(["Alice"]) });
  const s = memStore();
  for (let i = 0; i < 5; i++) await collect({ fetchFn: t.fetchFn, load: s.load, save: s.save, gap: 0, batch: 1 });
  assert.equal(t.calls.filter(u => u.includes("player=Alice")).length, 3);
  assert.equal(s.get().backfill.done, true);
});

test("a 429 stops the run without losing the member: the next run starts from them", async () => {
  let limited = true;
  const t = temple({ members: ["Alice", "Bob", "Cara"], players: { Alice: [item(1, "A", 1)], Bob: [item(2, "B", 2)], Cara: [item(3, "C", 3)] } });
  const fetchFn = async url => url.includes("player=Bob") && limited ? { ok: false, status: 429 } : t.fetchFn(url);
  const s = memStore();
  let r = await collect({ fetchFn, load: s.load, save: s.save, gap: 0 });
  assert.deepEqual(r.backfill, { done: false, next: 1, of: 3 });
  limited = false;
  r = await collect({ fetchFn, load: s.load, save: s.save, gap: 0 });
  assert.deepEqual(r.backfill, { done: true, next: 3, of: 3 });
  assert.equal(s.get().items.length, 3);
});

test("a failed group feed doesn't stop the backfill, and the public view hides the bookkeeping", async () => {
  const t = temple({ members: ["Alice"], players: { Alice: [item(100, "Old", 1)] } });
  const fetchFn = async url => url.includes("group_recent_items") ? { ok: false, status: 503 } : t.fetchFn(url);
  const s = memStore();
  await collect({ fetchFn, load: s.load, save: s.save, gap: 0 });
  const v = publicView(s.get());
  assert.equal(v.items.length, 1);
  assert.equal(v.groupPulledAt, null);
  assert.deepEqual(Object.keys(v.backfill), ["done", "members", "checked", "startedAt", "finishedAt"]);
});
