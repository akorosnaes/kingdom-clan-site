import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  addDiscordIds, addRsns, clearReadCache, discordIdToRsn, findMember, linkRsnsToMembers, readFromEventSubmissionsTable,
  readFromMembersTable, readTrialsForMember, rsnToDiscordId,
} from "../../netlify/lib/kb2/kb2-read.mjs";

const realFetch = globalThis.fetch;
let calls;

const s = value => ({ S: value });
const member = (discordId, rsn, extra = {}) => ({
  discordId: s(discordId), rsn: s(rsn), discordTag: s(extra.tag ?? `${rsn.toLowerCase()}#0`),
  alts: { L: (extra.alts ?? []).map(s) }, previousNames: { L: (extra.previous ?? []).map(s) },
});
const MEMBERS = [
  member("11111111111111111", "Alpha Main", { alts: ["Beta_Alt"], tag: "alpha" }),
  member("22222222222222222", "Beta Alt", { previous: ["Old-Name"] }),
];

beforeEach(() => {
  clearReadCache();
  calls = [];
  Object.assign(process.env, { KB_AWS_ACCESS_KEY_ID: "AKID", KB_AWS_SECRET_ACCESS_KEY: "secret", KB_AWS_REGION: "us-east-1" });
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    const target = opts.headers["x-amz-target"].split(".").pop();
    calls.push({ target, body });
    if (target === "GetItem") {
      const item = MEMBERS.find(m => m.discordId.S === body.Key.discordId?.S);
      return new Response(JSON.stringify(item ? { Item: item } : {}));
    }
    return new Response(JSON.stringify({ Items: target === "Scan" ? MEMBERS : [] }));
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const name of ["KB_AWS_ACCESS_KEY_ID", "KB_AWS_SECRET_ACCESS_KEY", "KB_AWS_REGION"]) delete process.env[name];
});

test("reading a whole table scans once and shares the result for a minute", async () => {
  await readFromMembersTable();
  await readFromMembersTable();
  assert.equal(calls.filter(c => c.target === "Scan").length, 1);
});

test("an RSN matches the main name first, then alts and old names, ignoring case, spaces, underscores and hyphens", async () => {
  assert.equal(await rsnToDiscordId("alpha main"), "11111111111111111");
  assert.equal(await rsnToDiscordId("beta_alt"), "22222222222222222");
  assert.equal(await rsnToDiscordId("old name"), "22222222222222222");
  assert.equal(await rsnToDiscordId("nobody"), null);
});

test("findMember takes a Discord id, a mention, an RSN or a Discord tag", async () => {
  assert.equal((await findMember("22222222222222222")).rsn, "Beta Alt");
  assert.equal((await findMember("<@!11111111111111111>")).rsn, "Alpha Main");
  assert.equal((await findMember("Old-Name")).rsn, "Beta Alt");
  assert.equal((await findMember("@Alpha")).rsn, "Alpha Main");
  assert.equal(await findMember("33333333333333333"), null);
  assert.equal(await findMember("  "), null);
});

test("discordIdToRsn reads one row by key", async () => {
  assert.equal(await discordIdToRsn("22222222222222222"), "Beta Alt");
  assert.equal(calls[0].target, "GetItem");
});

test("rows get a discordId from their RSN, or an rsn from their discordId, with one Members read", async () => {
  const withIds = await addDiscordIds([{ rsn: "Beta Alt", kc: 3 }, { rsn: "Ghost", kc: 1 }]);
  assert.deepEqual(withIds, [{ rsn: "Beta Alt", kc: 3, discordId: "22222222222222222" }, { rsn: "Ghost", kc: 1, discordId: null }]);

  const withRsns = await addRsns([{ who: "11111111111111111" }, { who: "x" }], "who");
  assert.deepEqual(withRsns, [{ who: "11111111111111111", rsn: "Alpha Main" }, { who: "x", rsn: null }]);
  assert.equal(calls.filter(c => c.target === "Scan").length, 1);
});

test("linkRsnsToMembers keys the result by the RSN as given", async () => {
  const links = await linkRsnsToMembers(["Beta_Alt", "Ghost", "Beta_Alt"]);
  assert.equal(links.size, 2);
  assert.equal(links.get("Beta_Alt").discordId, "22222222222222222");
  assert.equal(links.get("Ghost"), null);
});

test("table helpers query by partition key and index", async () => {
  await readFromEventSubmissionsTable("evt-1", { sortPrefix: "123#" });
  assert.equal(calls[0].target, "Query");
  assert.equal(calls[0].body.TableName, "EventSubmissions");
  assert.deepEqual(calls[0].body.ExpressionAttributeValues[":pk"], { S: "evt-1" });

  await readTrialsForMember("11111111111111111");
  assert.equal(calls[1].body.IndexName, "DiscordIdIndex");
});
