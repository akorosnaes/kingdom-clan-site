import { test } from "node:test";
import assert from "node:assert/strict";
import { nextRankAfter, qualifiedRank, rankProgressFor, rankStats, requirementsFor } from "../../netlify/lib/kb2/kb2-rank.mjs";
import { ACCOLADES, RANKS, RANK_ORDER } from "../../netlify/lib/kb2/kb2-ranks.mjs";

const NOW = Date.UTC(2026, 11, 1);
const DAY = 24 * 60 * 60 * 1000;

const member = (over = {}) => ({
  discordId: "1", rsn: "Alpha", clanRank: "Rank 1", tenure: 3, inactivity: 0, frozen: false, passedTrial: true,
  totalLvl: 1800, ehc: 0, accolades: { points: 5, accolades: [] }, events: { points: 5, eventIds: [] },
  bounties: { legacyClaims: 2, claims: [{ points: 1 }, {}] }, kudos: 0, donations: 0, serverboosts: 0, eventMVP: 0, ...over,
});

test("stats add up the way the bot does: tenure less inactivity and freeze, total points from their parts", () => {
  const stats = rankStats(member({ tenure: 6, inactivity: 1, events: { points: 4, legacyPoints: 3, eventIds: [] }, kudos: 2, donations: 1 }), NOW);
  assert.equal(stats.activeMembership, 5);
  assert.equal(stats.events, 7);
  assert.equal(stats.bounties, 4);
  assert.equal(stats.totalPoints, 5 + 4 + 4 + 2 + 1);

  const frozen = rankStats(member({ tenure: 6, frozen: true, freezeDate: Date.UTC(2026, 8, 1) }), NOW);
  assert.equal(frozen.activeMembership, 3);
});

test("tenure is re-derived from the join date in 30-day months", () => {
  assert.equal(rankStats(member({ tenure: 0, joinDate: NOW - 95 * DAY }), NOW).activeMembership, 3);
  assert.equal(rankStats(member({ tenure: 4, joinDate: 0 }), NOW).activeMembership, 4);
});

test("requirements list what they have against what is needed, skipping the ones a rank does not have", () => {
  const list = requirementsFor(member(), "Rank 2", NOW);
  assert.deepEqual(list.map(r => r.key), ["activeMembership", "accolades", "events", "totalPoints", "totalLvl", "bounties"]);
  const accolades = list.find(r => r.key === "accolades");
  assert.deepEqual([accolades.have, accolades.need, accolades.met], [5, 7, false]);
  assert.equal(list.find(r => r.key === "totalLvl").met, true);
  assert.throws(() => requirementsFor(member(), "Nope"), /Unknown rank/);
});

test("required accolades count a higher tier as holding the tiers below it", () => {
  const cox500 = { id: ACCOLADES["COX 500"].id, name: "COX 500" };
  const held = [cox500, { id: ACCOLADES["TOB 50"].id, name: "TOB 50" }];
  const req = requirementsFor(member({ accolades: { points: 50, accolades: held } }), "Rank 4", NOW).find(r => r.key === "requiredAccolades");
  assert.deepEqual(req.missing, ["TOA 50"]);
  assert.deepEqual(req.have, ["COX 50", "TOB 50"]);
});

test("the qualified rank is the highest one whose requirements are all met", () => {
  const strong = member({ tenure: 5, totalLvl: 2000, ehc: 1100, accolades: { points: 20, accolades: [] }, events: { points: 14, eventIds: [] }, bounties: { legacyClaims: 20, claims: [] } });
  assert.equal(qualifiedRank(strong, NOW), "Rank 3");
  assert.equal(qualifiedRank(member({ totalLvl: 100 }), NOW), "Guest");
  assert.equal(qualifiedRank(member({ clanRank: "Officer" }), NOW), "Officer");
});

test("a member who has not passed the trial stops at Trialist", () => {
  const sparse = { tenure: 1, accolades: { points: 0, accolades: [] }, events: { points: 1, eventIds: [] }, bounties: { legacyClaims: 0, claims: [] } };
  assert.equal(qualifiedRank(member({ ...sparse, clanRank: "Trialist", passedTrial: false }), NOW), "Trialist");
  assert.equal(qualifiedRank(member({ ...sparse, clanRank: "Trialist", passedTrial: true }), NOW), "Clan Mate");
});

test("progress names the next rank and what is missing for it", () => {
  const progress = rankProgressFor(member(), NOW);
  assert.equal(progress.rank, "Rank 1");
  assert.equal(progress.nextRank, "Rank 2");
  assert.equal(progress.meetsNextRank, false);
  assert.deepEqual(progress.missing.map(r => r.key), ["accolades", "events", "totalPoints", "bounties"]);
  assert.equal(progress.stats.totalPoints, 5 + 5 + 4);
});

test("a Trialist also needs the trial passed", () => {
  const progress = rankProgressFor(member({ clanRank: "Trialist", passedTrial: false, tenure: 3 }), NOW);
  assert.equal(progress.nextRank, "Clan Mate");
  assert.deepEqual(progress.missing.map(r => r.key), ["trial"]);
});

test("Guest, staff and Rank 7 have no next rank", () => {
  for (const rank of ["Guest", "Legacy", "Owner", "Rank 7"]) assert.equal(nextRankAfter(rank), null);
  assert.equal(nextRankAfter("Clan Mate"), "Rank 1");
  assert.deepEqual(rankProgressFor(member({ clanRank: "Rank 7" }), NOW).requirements, []);
});

test("the copied rank table is complete and climbs", () => {
  for (const name of RANK_ORDER) assert.ok(RANKS[name], name);
  const numbers = RANK_ORDER.map(name => RANKS[name].rankNumber);
  assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
  for (const rank of Object.values(RANKS)) for (const name of rank.requiredAccolades) assert.ok(ACCOLADES[name]?.id, name);
});
