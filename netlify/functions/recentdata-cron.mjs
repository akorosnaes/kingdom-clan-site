// Scheduled, every 5 minutes: keeps the /recentdata archive of the clan's collection log items (see ../lib/recentdata.mjs).
// While the one-time backfill runs, each run reads the next 4 members' own lists (Temple allows about 10 requests a minute),
// so the clan takes about 4 to 5 hours. After that a run only does something once a day: pull the group feed, which holds
// about 12 days. Every other run reads the archive, sees nothing is due and stops.
import { getStore } from "@netlify/blobs";
import { collect, due } from "../lib/recentdata.mjs";

const store = () => getStore({ name: "recentdata", consistency: "strong" });

export default async () => {
  const s = store();
  const a = await s.get("archive", { type: "json" });
  if (!due(a)) return;
  const r = await collect({ load: async () => a, save: x => s.setJSON("archive", x), log: (...m) => console.log(...m) });
  console.log("recentdata:", r.added, "new,", r.total, "kept, backfill", r.backfill.done ? "done" : `${r.backfill.next}/${r.backfill.of}`);
};

export const config = { schedule: "*/5 * * * *" };
