// /api/recentdata
//   GET  anyone: the kept archive of the clan's collection log items for the /recentdata page:
//        { items: [[unix, player, itemId, itemName, notable(0/1)], ...] newest first, updated, groupPulledAt, backfill }.
//        Filled by recentdata-cron.mjs; empty until its first run. Served from Netlify's CDN cache for 5 minutes.
import { getStore } from "@netlify/blobs";
import { publicView } from "../lib/recentdata.mjs";

export default async req => {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405, headers: { allow: "GET" } });
  const a = await getStore({ name: "recentdata", consistency: "strong" }).get("archive", { type: "json" });
  return new Response(JSON.stringify(publicView(a)), { headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=0, must-revalidate",
    "netlify-cdn-cache-control": "public, s-maxage=300, stale-while-revalidate=600",
  } });
};

export const config = { path: "/api/recentdata" };
