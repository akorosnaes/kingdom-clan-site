// Names, keys and indexes of the KingdomBot DynamoDB tables, as defined in the bot's CDK stack
// (KingdomBotDev, packages/common/constructs/src/app/kingdom-bot.ts). Prod table names have no suffix.
// Row shapes are in kb2-types.d.ts. Update both when the bot adds or changes a table.

/** @typedef {{ name: string, type: "S" | "N" }} KeyAttr */
/** @typedef {{ partition: KeyAttr, sort?: KeyAttr }} KeySchema */
/** @typedef {KeySchema & { indexes: Record<string, KeySchema>, ttl?: string }} TableSchema */

/** @type {(name: string) => KeyAttr} */
const S = name => ({ name, type: "S" });
/** @type {(name: string) => KeyAttr} */
const N = name => ({ name, type: "N" });

/** @type {Record<keyof import("./kb2-types").Kb2Rows, TableSchema>} */
export const TABLES = {
  Members: { partition: S("discordId"), indexes: { RSNIndex: { partition: S("rsn") }, DiscordTagIndex: { partition: S("discordTag") } } },
  Bounties: { partition: S("id"), indexes: { NameIndex: { partition: S("name") } } },
  Events: { partition: S("id"), indexes: { EventShortIdIndex: { partition: N("eventShortId") } } },
  OngoingBounties: { partition: S("id"), indexes: { BountyIdIndex: { partition: S("bountyId") } } },
  UnknownParticipants: { partition: S("id"), indexes: {} },
  KudosMessages: { partition: S("id"), indexes: {} },
  SplitImages: { partition: S("id"), indexes: {} },
  Leaderboards: { partition: S("id"), indexes: {} },
  MemberLeaderboardParticipation: { partition: S("discordId"), sort: S("category"), indexes: {} },
  ApprovalRequests: {
    partition: S("approvalId"), ttl: "expiresAt",
    indexes: { UserIndex: { partition: S("userId"), sort: N("createdAt") }, StatusIndex: { partition: S("status"), sort: N("createdAt") } },
  },
  BountyHistory: { partition: S("id"), indexes: { BountyIdIndex: { partition: S("bountyId"), sort: N("launchedAt") } } },
  Counters: { partition: S("counterName"), indexes: {} },
  EventSubmissions: { partition: S("eventId"), sort: S("submissionId"), indexes: {} },
  Trials: {
    partition: S("trialId"), sort: S("entryId"),
    indexes: { DiscordIdIndex: { partition: S("discordId"), sort: N("startedAt") }, OpenTrialsIndex: { partition: S("openTrial"), sort: N("endsAt") } },
  },
  Applicants: { partition: S("discordId"), indexes: { ThreadIndex: { partition: S("threadId") } } },
  Waitlist: { partition: S("discordId"), indexes: {} },
  FeatureGates: { partition: S("gateName"), indexes: {} },
};

/**
 * The table's schema, throwing on a name that is not a KingdomBot table.
 * @param {string} table
 * @returns {TableSchema}
 */
export function tableSchema(table){
  const schema = Object.hasOwn(TABLES, table) ? TABLES[/** @type {keyof typeof TABLES} */ (table)] : null;
  if (!schema) throw new Error(`Unknown KingdomBot table: ${table}`);
  return schema;
}

/**
 * The table's primary-key attribute names, partition first.
 * @param {string} table
 */
export function keyNames(table){
  const { partition, sort } = tableSchema(table);
  return sort ? [partition.name, sort.name] : [partition.name];
}
