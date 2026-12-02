// Easy reads of the KingdomBot tables, built on kb2.mjs. Start here instead of calling getItem/queryAll/scanAll.
//
//   readFromXTable(...)   rows of table X (an array). With no arguments, every row (cached for a minute).
//   getFromXTable(key)    one row by primary key, or null.
//   findMember(who)       a member by Discord id, mention, any RSN they have used, or Discord tag.
//   rsnToDiscordId(rsn), discordIdToRsn(id), addDiscordIds(rows), addRsns(rows), linkRsnsToMembers(rsns)
//
// Rows are raw and hold private fields (Discord IDs, trial votes, bounty passwords). Handlers must copy out
// only the public fields into their own objects, never return a row. Tables without a helper here:
// readFromTable(name, ...) and getFromTable(name, key) work on any table in kb2-tables.mjs.
import { getItem, queryAll, scanAll } from "./kb2.mjs";

/** @typedef {import("./kb2-types").Kb2Rows} Kb2Rows */
/** @typedef {import("./kb2-types").Member} Member */
/** @typedef {{ index?: string, value?: string | number, sortPrefix?: string, reverse?: boolean, limit?: number }} ReadOptions */

const CACHE_MS = 60_000;
/** @type {Map<string, { at: number, rows: Promise<any[]> }>} */
const scans = new Map();

/** Forgets cached full-table reads. Tests call this; handlers rarely need to. */
export function clearReadCache(){ scans.clear(); }

// A full scan costs one read per row, so repeat reads within a minute share one scan. A failed scan is not kept.
function cachedScan(table, index){
  const id = `${table}:${index || ""}`;
  const hit = scans.get(id);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.rows;
  const rows = scanAll(table, { index });
  scans.set(id, { at: Date.now(), rows });
  rows.catch(() => scans.delete(id));
  return rows;
}

/**
 * Rows of any table. With `value`, the rows whose partition key (or `index` partition key) equals it, optionally
 * narrowed by `sortPrefix`, `reverse` and `limit`. Without `value`, every row of the table or index.
 * @template {keyof Kb2Rows} T
 * @param {T} table
 * @param {ReadOptions} [options]
 * @returns {Promise<Kb2Rows[T][]>}
 */
export function readFromTable(table, options = {}){
  if (options.value !== undefined) return queryAll(table, options);
  if (options.limit !== undefined) return scanAll(table, { index: options.index, limit: options.limit });
  return cachedScan(table, options.index);
}

/**
 * One row of any table by primary key, for example getFromTable("Trials", { trialId, entryId }).
 * @template {keyof Kb2Rows} T
 * @param {T} table
 * @param {Record<string, string | number>} key
 * @returns {Promise<Kb2Rows[T] | null>}
 */
export const getFromTable = (table, key) => getItem(table, key);

// Members. Indexes: RSNIndex (rsn), DiscordTagIndex (discordTag).
/** @param {ReadOptions} [options] */
export const readFromMembersTable = options => readFromTable("Members", options);
/** @param {string} discordId */
export const getFromMembersTable = discordId => getFromTable("Members", { discordId });

// Events. Index: EventShortIdIndex (eventShortId).
/** @param {ReadOptions} [options] */
export const readFromEventsTable = options => readFromTable("Events", options);
/** @param {string} id */
export const getFromEventsTable = id => getFromTable("Events", { id });
/** @param {number} eventShortId */
export async function getEventByShortId(eventShortId){
  return (await readFromTable("Events", { index: "EventShortIdIndex", value: eventShortId, limit: 1 }))[0] ?? null;
}

// EventSubmissions: partition eventId, sort submissionId (Turkey Trot rows start with "<discordId>#").
/**
 * @param {string} eventId
 * @param {Omit<ReadOptions, "value" | "index">} [options]
 */
export const readFromEventSubmissionsTable = (eventId, options) => readFromTable("EventSubmissions", { ...options, value: eventId });
/**
 * @param {string} eventId
 * @param {string} submissionId
 */
export const getFromEventSubmissionsTable = (eventId, submissionId) => getFromTable("EventSubmissions", { eventId, submissionId });

// Trials: partition trialId, sort entryId. Index: DiscordIdIndex (discordId, startedAt).
/** @param {ReadOptions} [options] */
export const readFromTrialsTable = options => readFromTable("Trials", options);
/**
 * @param {string} trialId
 * @param {string} entryId
 */
export const getFromTrialsTable = (trialId, entryId) => getFromTable("Trials", { trialId, entryId });
/** Every trial row for one member, oldest first. @param {string} discordId */
export const readTrialsForMember = discordId => readFromTable("Trials", { index: "DiscordIdIndex", value: discordId });

/** @param {ReadOptions} [options] */
export const readFromBountiesTable = options => readFromTable("Bounties", options);
/** @param {string} id */
export const getFromBountiesTable = id => getFromTable("Bounties", { id });
/** @param {ReadOptions} [options] */
export const readFromBountyHistoryTable = options => readFromTable("BountyHistory", options);
/** @param {ReadOptions} [options] */
export const readFromLeaderboardsTable = options => readFromTable("Leaderboards", options);
/** @param {ReadOptions} [options] */
export const readFromWaitlistTable = options => readFromTable("Waitlist", options);
/** @param {ReadOptions} [options] */
export const readFromFeatureGatesTable = options => readFromTable("FeatureGates", options);

// Linking RSNs and Discord IDs.

/** The key two RSNs are compared by: case, spaces, underscores and hyphens do not matter (same rule as the bot). */
export const rsnKey = rsn => String(rsn ?? "").trim().replace(/[_-]/g, " ").replace(/\s+/g, " ").toLowerCase();

// Legacy rows can hold a bare comma-separated string instead of a list.
const nameList = value => (Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [])
  .filter(name => typeof name === "string").map(name => name.trim()).filter(Boolean);

/**
 * Every name a member has: main RSN, alts, previous names, then misspellings.
 * @param {Pick<Member, "rsn"> & Partial<Member>} member
 */
export const memberNames = member => [member.rsn, ...nameList(member.alts), ...nameList(member.previousNames), ...nameList(member.misspellings)].filter(Boolean);

// The name sources in the order a match is trusted: a main RSN beats someone else's alt or old name.
/** @type {((member: Partial<Member>) => string[])[]} */
const NAME_SOURCES = [m => [m.rsn ?? ""], m => nameList(m.alts), m => nameList(m.previousNames), m => nameList(m.misspellings)];

const DISCORD_ID = /^(?:<@!?(\d{17,20})>|(\d{17,20}))$/;

/**
 * The member with this RSN as their main name, an alt, a previous name or a misspelling (in that order), or null.
 * @param {string} rsn
 * @param {Member[]} [members] rows to search; defaults to the cached Members table
 * @returns {Promise<Member | null>}
 */
export async function findMemberByRsn(rsn, members){
  const key = rsnKey(rsn);
  if (!key) return null;
  const rows = members ?? await readFromMembersTable();
  for (const names of NAME_SOURCES) {
    const hit = rows.find(m => names(m).some(name => rsnKey(name) === key));
    if (hit) return hit;
  }
  return null;
}

/**
 * A member from whatever someone typed: a Discord id or mention, an RSN (any name they have used), or a Discord
 * tag with or without "@".
 * @param {string} who
 * @returns {Promise<Member | null>}
 */
export async function findMember(who){
  const text = String(who ?? "").trim();
  if (!text) return null;
  const id = DISCORD_ID.exec(text);
  if (id) return getFromMembersTable(id[1] || id[2]);
  const members = await readFromMembersTable();
  const tag = text.replace(/^@/, "").toLowerCase();
  return await findMemberByRsn(text, members) ?? members.find(m => m.discordTag?.toLowerCase() === tag) ?? null;
}

/** @param {string} rsn @returns {Promise<string | null>} */
export async function rsnToDiscordId(rsn){ return (await findMemberByRsn(rsn))?.discordId ?? null; }

/** The member's current main RSN. @param {string} discordId @returns {Promise<string | null>} */
export async function discordIdToRsn(discordId){ return (await getFromMembersTable(discordId))?.rsn ?? null; }

/**
 * Looks up many RSNs with one Members read. The map is keyed by the RSN as given, and holds null for no match.
 * @param {string[]} rsns
 * @returns {Promise<Map<string, Member | null>>}
 */
export async function linkRsnsToMembers(rsns){
  const members = await readFromMembersTable();
  return new Map(await Promise.all([...new Set(rsns)].map(async rsn => [rsn, await findMemberByRsn(rsn, members)])));
}

/**
 * Copies of the rows with `discordId` added from the RSN in `field` (null when no member matches).
 * @template {Record<string, any>} R
 * @param {R[]} rows
 * @param {string} [field]
 * @returns {Promise<(R & { discordId: string | null })[]>}
 */
export async function addDiscordIds(rows, field = "rsn"){
  const links = await linkRsnsToMembers(rows.map(row => row[field]));
  return rows.map(row => ({ ...row, discordId: links.get(row[field])?.discordId ?? null }));
}

/**
 * Copies of the rows with `rsn` added from the Discord id in `field` (null when no member matches).
 * @template {Record<string, any>} R
 * @param {R[]} rows
 * @param {string} [field]
 * @returns {Promise<(R & { rsn: string | null })[]>}
 */
export async function addRsns(rows, field = "discordId"){
  const byId = new Map((await readFromMembersTable()).map(m => [m.discordId, m.rsn]));
  return rows.map(row => ({ ...row, rsn: byId.get(row[field]) ?? null }));
}
