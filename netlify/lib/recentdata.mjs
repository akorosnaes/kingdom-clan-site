// The clan's collection log history from TempleOSRS, kept for good (the /recentdata page).
//
// Temple's group feed only holds the newest 200 items (about 12 days), so we keep our own archive:
//   - Backfill, once: every member's own recent list (up to 200 items each, often months back), a batch of members per run.
//   - Then each run: the group feed, which easily covers the time between runs.
// Items are only ever added; nothing is dropped when it falls off Temple's lists.
//
// Archive (one JSON blob):
//   { items: [[unix, player, itemId, itemName, notable(0/1)], ...] newest first,
//     updated, groupPulledAt, backfill: { members: [...], next, done, startedAt, finishedAt } }

export const GROUP = 1710;
export const TEMPLE = "https://templeosrs.com/api/";
const HEADERS = { "user-agent": "KingdomClanSite/1.0 (kingdomosrs.com/recentdata)" };

// One item from either Temple list, as a compact row. Player lists don't name the player, so it's passed in.
export function toRow(x, player){
  const t = Number(x.date_unix) || Math.floor(Date.parse(String(x.date || "").replace(" ", "T") + "Z") / 1000) || 0;
  return [t, x.player_name_with_capitalization || x.player || player || "", Number(x.id) || 0, x.name || "", x.notable_item ? 1 : 0];
}
// Same item for the same player at the same moment is the same drop, whichever list it came from.
const keyOf = r => `${r[0]}|${r[1].toLowerCase()}|${r[2]}`;

// Adds rows the archive doesn't have yet. A group row wins over a player row for the name's capitalisation.
export function merge(items, rows){
  const at = new Map(items.map((r, i) => [keyOf(r), i]));
  let added = 0;
  for (const r of rows) {
    if (!r[0] || !r[1] || !r[3]) continue;
    const k = keyOf(r);
    if (at.has(k)) { const old = items[at.get(k)]; if (r[1] !== old[1] && r[1] !== r[1].toLowerCase()) old[1] = r[1]; if (r[4]) old[4] = 1; continue; }
    at.set(k, items.length); items.push(r); added++;
  }
  items.sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1]));
  return added;
}

const getJSON = async (fetchFn, path) => {
  const r = await fetchFn(TEMPLE + path, { headers: HEADERS });
  if (!r.ok) throw Object.assign(new Error(`${path}: HTTP ${r.status}`), { status: r.status });
  return r.json();
};
const rowsOf = (j, player) => Object.values((j && j.data) || {}).filter(x => x && x.name).map(x => toRow(x, player));

export const fetchGroup = async fetchFn => rowsOf(await getJSON(fetchFn, `collection-log/group_recent_items.php?group=${GROUP}&count=200`));
export const fetchPlayer = async (fetchFn, player) => {
  const j = await getJSON(fetchFn, `collection-log/player_recent_items.php?player=${encodeURIComponent(player)}&count=200`);
  // A member Temple doesn't track comes back as an error object, which is just "no items"
  return j && j.error ? [] : rowsOf(j, player);
};
export const fetchMembers = async fetchFn => {
  const j = await getJSON(fetchFn, `groupmembers.php?id=${GROUP}`);
  if (!Array.isArray(j) || !j.length) throw new Error("no member list");
  return j.map(String);
};

export const emptyArchive = () => ({ items: [], updated: null, groupPulledAt: null, backfill: null });

// Temple allows roughly 10 requests a minute; a burst gets 429s for a few minutes. So: one request every 6 seconds,
// 4 requests per run (about 20 s, inside a scheduled function's 30 s), and the group feed once a day (it holds about 12 days).
export const GROUP_EVERY = 20 * 3600 * 1000; // "once a day", with slack so a run never just misses it
const groupDue = (a, now) => !a.groupPulledAt || now - Date.parse(a.groupPulledAt) >= GROUP_EVERY;
// Whether a run has anything to do: backfill still going, or the daily group pull is due.
export const due = (a, now = Date.now()) => !a || !a.backfill || !a.backfill.done || groupDue(a, now);

// One collector run: at most `batch` requests to Temple, `gap` ms apart. The group feed if it's due (and the member list the
// first time), then while the backfill isn't done, as many members as the rest of the budget allows. If Temple says 429 the run stops there and the next run carries on from that member.
// Any other failure is retried on a later run (up to 3 tries), so one bad response doesn't lose a history.
const pause = ms => new Promise(r => setTimeout(r, ms));
export async function collect({ fetchFn = fetch, load, save, now = Date.now(), batch = 4, gap = 6000, log = () => {} }){
  const a = (await load()) || emptyArchive();
  let added = 0, calls = 0;
  const wait = async () => { if (calls++) await pause(gap); };
  if (groupDue(a, now)) {
    await wait();
    try { added += merge(a.items, await fetchGroup(fetchFn)); a.groupPulledAt = new Date(now).toISOString(); }
    catch (e) { log("group feed failed:", e.message); }
  }
  if (!a.backfill) { await wait(); a.backfill = { members: await fetchMembers(fetchFn), next: 0, done: false, retries: {}, startedAt: new Date(now).toISOString(), finishedAt: null }; }
  const b = a.backfill;
  if (!b.done) {
    while (calls < batch && b.next < b.members.length) {
      const p = b.members[b.next];
      await wait();
      try { added += merge(a.items, await fetchPlayer(fetchFn, p)); b.next++; }
      catch (e) {
        if (e.status === 429) { log("Temple rate limit, carrying on next run from", p); break; }
        b.next++; b.retries = b.retries || {}; b.retries[p] = (b.retries[p] || 0) + 1; if (b.retries[p] < 3) b.members.push(p); log("member failed:", p, e.message);
      }
    }
    if (b.next >= b.members.length) { b.done = true; b.finishedAt = new Date(now).toISOString(); }
  }
  a.updated = new Date(now).toISOString();
  await save(a);
  return { added, total: a.items.length, backfill: { done: b.done, next: b.next, of: b.members.length } };
}

// What /api/recentdata serves: the archive minus the collector's bookkeeping.
export const publicView = a => ({
  items: (a && a.items) || [], updated: (a && a.updated) || null, groupPulledAt: (a && a.groupPulledAt) || null,
  backfill: a && a.backfill ? { done: a.backfill.done, members: a.backfill.members.length, checked: Math.min(a.backfill.next, a.backfill.members.length),
    startedAt: a.backfill.startedAt, finishedAt: a.backfill.finishedAt } : null,
});
