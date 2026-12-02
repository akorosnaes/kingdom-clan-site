// A member's rank and what they still need for the next one, worked out from their Members row with the same
// rules and numbers as the bot (KingdomBotDev rankUtils.ts: calculatePotentialRank, meetsRankRequirements,
// getNextRank). The requirement numbers are in kb2-ranks.mjs; recopy them when the bot changes them.
//
//   getRankProgress("Zezima")          by Discord id, mention, RSN or tag; null when there is no such member
//   rankProgressFor(memberRow)         the same from a row you already read
//   qualifiedRank(memberRow)           the highest rank their stats earn
//   requirementsFor(memberRow, "Rank 3")  each requirement with what they have and what is needed
//
// The result holds derived numbers only, no raw row, but it does carry discordId. Drop it before sending to a browser.
import { ACCOLADES, ADMIN_RANKS, EARNED_RANKS, RANKS, RANK_ORDER } from "./kb2-ranks.mjs";
import { findMember } from "./kb2-read.mjs";

/** @typedef {import("./kb2-types").Member} Member */
/** @typedef {{ key: string, label: string, have: number | boolean | string[], need: number | boolean | string[], met: boolean, missing?: string[] }} Requirement */
/** @typedef {{ discordId: string, rsn: string, rank: string, qualifiedRank: string, nextRank: string | null, meetsNextRank: boolean, requirements: Requirement[], missing: Requirement[], stats: Stats }} RankProgress */
/** @typedef {{ activeMembership: number, accolades: number, events: number, totalPoints: number, totalLvl: number, ehc: number, bounties: number }} Stats */

const DAY_MS = 24 * 60 * 60 * 1000;
const EARLIEST_JOIN_MS = Date.UTC(2010, 0, 1);

// Whole calendar months from `from` to `now`, never negative.
function monthsSince(from, now){
  const start = new Date(from), end = new Date(now);
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  start.setUTCMonth(start.getUTCMonth() + months);
  if (start.getTime() > now) months--;
  return Math.max(0, months);
}

// Bounty points: legacy claims plus each claim's points (1 when unset). Old rows can hold a bare number.
function bountyCount(bounties){
  if (typeof bounties === "number") return bounties;
  if (!bounties) return 0;
  return (bounties.legacyClaims || 0) + (bounties.claims ?? []).reduce((sum, claim) => sum + (claim.points ?? 1), 0);
}

// Months since joining, as the bot corrects a stale tenure from joinDate before ranking. A missing or implausible
// join date keeps the stored tenure.
function tenureOf(member, now){
  const joined = typeof member.joinDate === "number" ? member.joinDate : member.joinDate ? new Date(member.joinDate).getTime() : NaN;
  if (!Number.isFinite(joined) || joined < EARLIEST_JOIN_MS) return member.tenure ?? 0;
  const derived = Math.floor(Math.max(0, Math.floor((now - joined) / DAY_MS)) / 30);
  return derived > 0 ? derived : member.tenure ?? 0;
}

/**
 * The numbers ranks are judged on. activeMembership is tenure less recorded inactivity and any current freeze.
 * totalPoints is recomputed from its parts, as the bot does before ranking.
 * @param {Member} member
 * @param {number} [now]
 * @returns {Stats}
 */
export function rankStats(member, now = Date.now()){
  const frozenMonths = member.frozen && member.freezeDate ? monthsSince(member.freezeDate, now) : 0;
  const bounties = bountyCount(member.bounties);
  return {
    activeMembership: tenureOf(member, now) - (member.inactivity || 0) - frozenMonths,
    accolades: member.accolades?.points || 0,
    events: (member.events?.points || 0) + (member.events?.legacyPoints ?? 0),
    totalPoints: (member.accolades?.points || 0) + (member.events?.points || 0) + bounties + (member.kudos || 0)
      + (member.donations || 0) + (member.serverboosts || 0) + (member.eventMVP || 0),
    totalLvl: member.totalLvl || 0,
    ehc: member.ehc || 0,
    bounties,
  };
}

// Role ids the member counts as holding: each accolade they have plus every tier below it.
function heldAccoladeIds(member){
  const byId = new Map(Object.values(ACCOLADES).map(a => [a.id, a]));
  const held = new Set();
  for (const entry of member.accolades?.accolades ?? []) {
    if (!entry?.id) continue;
    held.add(entry.id);
    for (let tier = byId.get(ACCOLADES[entry.name]?.prevId); tier; tier = byId.get(tier.prevId)) held.add(tier.id);
  }
  return held;
}

const NUMBER_REQUIREMENTS = [
  ["activeMembership", "Active membership (months)"],
  ["accolades", "Accolade points"],
  ["events", "Event points"],
  ["totalPoints", "Total points"],
  ["totalLvl", "Total level"],
  ["ehc", "EHC"],
  ["bounties", "Bounties"],
];

/**
 * Each requirement of `rankName` with what the member has, what is needed and whether it is met. Requirements the
 * rank does not have (-1) are left out. Leaving Trialist also needs the trial passed.
 * @param {Member} member
 * @param {string} rankName
 * @param {number} [now]
 * @returns {Requirement[]}
 */
export function requirementsFor(member, rankName, now = Date.now()){
  const rank = RANKS[rankName];
  if (!rank) throw new Error(`Unknown rank: ${rankName}`);
  const stats = rankStats(member, now);
  /** @type {Requirement[]} */
  const list = NUMBER_REQUIREMENTS
    .filter(([key]) => rank[key] !== -1)
    .map(([key, label]) => ({ key, label, have: stats[key], need: rank[key], met: stats[key] >= rank[key] }));

  if (rank.requiredAccolades.length) {
    const held = heldAccoladeIds(member);
    const missing = rank.requiredAccolades.filter(name => !ACCOLADES[name]?.id || !held.has(ACCOLADES[name].id));
    list.push({
      key: "requiredAccolades", label: "Required accolades", need: rank.requiredAccolades, missing, met: missing.length === 0,
      have: rank.requiredAccolades.filter(name => !missing.includes(name)),
    });
  }
  if (member.clanRank === "Trialist") {
    const passed = member.passedTrial === true;
    list.push({ key: "trial", label: "Clan trial passed", have: passed, need: true, met: passed });
  }
  return list;
}

/**
 * The highest rank their stats earn, Guest if none. Like the bot, a member who has not passed the trial stops at
 * Trialist, and staff ranks are returned as they are.
 * @param {Member} member
 * @param {number} [now]
 */
export function qualifiedRank(member, now = Date.now()){
  if (ADMIN_RANKS.includes(member.clanRank)) return member.clanRank;
  let highest = "Guest";
  for (const name of RANK_ORDER) {
    if (!requirementsFor({ ...member, clanRank: "Guest" }, name, now).every(r => r.met)) continue;
    if (member.passedTrial !== true && RANK_ORDER.indexOf(name) > RANK_ORDER.indexOf("Trialist")) break;
    highest = name;
  }
  return highest;
}

/**
 * The rank after `rank` on the earned path, or null for Guest, staff ranks and Rank 7.
 * @param {string} rank
 */
export function nextRankAfter(rank){
  const i = EARNED_RANKS.indexOf(rank);
  return i === -1 || i === EARNED_RANKS.length - 1 ? null : EARNED_RANKS[i + 1];
}

/**
 * Rank, the rank their stats earn, the next rank and what is still missing for it, from a Members row.
 * @param {Member} member
 * @param {number} [now]
 * @returns {RankProgress}
 */
export function rankProgressFor(member, now = Date.now()){
  const next = nextRankAfter(member.clanRank);
  const requirements = next ? requirementsFor(member, next, now) : [];
  return {
    discordId: member.discordId, rsn: member.rsn, rank: member.clanRank, qualifiedRank: qualifiedRank(member, now), nextRank: next,
    meetsNextRank: next !== null && requirements.every(r => r.met), requirements, missing: requirements.filter(r => !r.met),
    stats: rankStats(member, now),
  };
}

/**
 * `rankProgressFor` for whoever `who` names: a Discord id, mention, any RSN they have used, or a Discord tag.
 * @param {string} who
 * @returns {Promise<RankProgress | null>}
 */
export async function getRankProgress(who){
  const member = await findMember(who);
  return member ? rankProgressFor(member) : null;
}
