// Row shapes of the KingdomBot DynamoDB tables, copied from the bot repo
// (KingdomBotDev, packages/kingdom-bot/src/constructs/database/schemas). Types only:
// nothing here runs. Recopy when a bot schema changes. Table names and keys are in
// kb2-tables.mjs.

export interface Accolade {
  name: string;
  value: number;
  id: string;
}

export interface Accolades {
  points: number;
  accolades: Accolade[];
}

export interface Events {
  points: number;
  eventIds: string[];
  /**
   * Event points carried over from legacy events that no longer exist as
   * records. Total event points = points + (legacyPoints ?? 0). Absent on
   * KB2-native members.
   */
  legacyPoints?: number;
}

export interface Splits {
  value: number;
  imageUrls: string[];
}

export interface GearReq {
  ma1Cape?: boolean;
  ma2Cape?: boolean;
  questCape?: boolean;
  diaryCape?: boolean;
  maxCape?: boolean;
  fireCape?: boolean;
  infernoCape?: boolean;
  avasAccumulator?: boolean;
  avasAssembler?: boolean;
  quiver?: boolean;
  piety?: boolean;
  rigour?: boolean;
  augury?: boolean;
  salveAmuletEI?: boolean;
  bRing?: boolean;
  zenytes?: boolean;
  voidRegular?: boolean;
  voidElite?: boolean;
  torso?: boolean;
  dragonDefender?: boolean;
  avernicDefender?: boolean;
  barrowsGloves?: boolean;
  slayerHelmet?: boolean;
  bookOfTheDead?: boolean;
  amuletOfRancor?: boolean;
  dragonWarhammer?: boolean;
  elderMaul?: boolean;
  twistedBow?: boolean;
  tumekenShadow?: boolean;
  scytheOfVitur?: boolean;
}

export interface CaReq {
  easy?: boolean;
  medium?: boolean;
  hard?: boolean;
  elite?: boolean;
  master?: boolean;
  grandmaster?: boolean;
}

export interface Learner {
  name: string;
  killCount: number;
}

// Source type is Date; DynamoDB stores it as a string or epoch ms.
export interface LearnerBoss {
  date: number | string;
  learners: Learner[];
  boss: string;
}

export type BountyClaim = {
  item: string;
  month: number; // 1-12
  year: number; // e.g. 2025
  points?: number;
};

export type MemberBounties = {
  legacyClaims: number;
  claims: BountyClaim[];
  // Ids of permanent (tier-8) bounties this member has already claimed once.
  permanentBountyIdsClaimed?: string[];
};

export type PreviousValues = {
  rank: string;
  rankNumber: number;
  totalPoints: number;
  tenure: number;
  events: { points: number; eventIds: string[]; legacyPoints?: number };
  bounties: MemberBounties;
  accolades: {
    points: number;
    accolades: Array<{ name: string; value: number; id: string }>;
  };
  frozenAt: number; // timestamp when they were frozen
  resetAt: number; // timestamp when the reset was applied
};

export interface Member {
  discordId: string;
  discordTag: string;
  /** Discord server nickname, refreshed on /fixranks and when the member runs a command. */
  discordNickname?: string;
  rsn: string;
  alts: string[];
  previousNames: string[];
  /**
   * Extra (usually misspelled) names that map to this member. Used only to
   * attribute events from UnknownParticipants; not shown by /listnames. Absent
   * on members created before the field existed.
   */
  misspellings?: string[];
  joinDate: number;
  rankUpDate: number;
  clanRank: string;
  rankNumber: number;
  totalPoints: number;
  tenure: number;
  accolades: Accolades;
  events: Events;
  introduction: boolean;
  passedTrial?: boolean;
  passedTrialTimestamp?: number;
  trialThreadId?: string;
  trialId?: string;
  trialCheckDate?: number;
  /** Trial time left (ms) captured at freeze, so the re-trial on unfreeze runs for min(remaining + 15d, 30d). */
  trialRemainingMsAtFreeze?: number;
  trialDecisionMessageId?: string;
  trialDecisionChannelId?: string;
  trialDecisionApprovals?: string[];
  trialDecisionDenials?: string[];
  trialDecisionExtensions?: string[];
  awaitingRetrial?: boolean;
  /**
   * Set when a trial fails. While `trialCooldown` is true and
   * `trialCooldownUntil` is in the future the member cannot `/apply`;
   * `/updateuser trialCooldown false` lifts it early. Both stay on the row until
   * a re-application is approved, so `trialCooldownUntil > 0` also marks a failed
   * trialist who has to re-apply rather than be re-ranked.
   */
  trialCooldown?: boolean;
  trialCooldownUntil?: number;
  donations: number;
  serverboosts: number;
  bounties: MemberBounties;
  recruits: string[];
  splits: Splits;
  gearReq: GearReq;
  caReq: CaReq;
  eventMVP: number;
  kudos: number;
  lastKudosGiven?: number;
  penalties: number;
  lastExternalApiCallDate: number;
  inactivity: number;
  daily: number;
  bossKcs: Record<string, number>;
  learnerBossMentor: LearnerBoss[];
  skillOfTheWeek: number;
  bossOfTheWeek: number;
  botInteractions: number;
  discordGroupings: number;
  clanPollInteractions: number;
  socialMediaInteractions: number;
  totalExp: number;
  totalLvl: number;
  ehp: number;
  ehb: number;
  ehc: number;
  frozen: boolean;
  freezeDate: number;
  /**
   * True when the WOM auto-update froze this member (their main RSN left the
   * group). Only auto-frozen members are auto-unfrozen when their RSN returns,
   * so a manual admin freeze is never reversed by the sync. Cleared on any
   * unfreeze.
   */
  wasAutoFrozen?: boolean;
  freezeReason?: string;
  monthsOfInactivity: number;
  lastInteractionDate: number;
  lastRankUpTimestamp?: number;
  previousValues?: PreviousValues;
  trueRank?: string;
  previousEntry?: string;
  /**
   * Cached Wise Old Man player id. Populated by the WOM auto-update sync so
   * group-activity LEFT events (which only carry playerId) can be correlated
   * back to a local member. Optional to keep pre-existing rows valid.
   */
  womPlayerId?: number;
  /**
   * Timestamp (ms) of the member's last manual `/rsn` change. Gives a grace
   * window before the WOM auto-update freezes or renames them while the group
   * roster hasn't caught up to the new name yet. Set only by `/rsn`.
   */
  lastManualNameChange?: number;
  /**
   * Floored percent of the collection log completed (0-100), from the WOM sync.
   * `collectionLogPercentDate` is when it last changed; the sync applies a
   * 60-day cooldown before it will lower this, so a new-slot release doesn't
   * instantly drop a member. Storage only for now - no rank/points impact.
   */
  collectionLogPercent?: number;
  collectionLogPercentDate?: number;
  discoveredThrough?: string;
  /**
   * Birthday as `MM-DD` (no year), set once by the member with /birthday; admins
   * can change it. Announced daily in members-general.
   */
  birthday?: string;
}

export type EventKind =
  | 'attendance'
  | 'imageSubmission'
  | 'gpCompetition'
  | 'bossKc'
  | 'tileRace'
  | 'turkeyTrot';

/** Sort direction for a gp competition: highest total wins, or lowest total wins. */
export type GpDirection = 'highest' | 'lowest';

export interface EventDrop {
  rsn: string;
  discordId: string;
  imgurUrl: string;
  timestamp: number;
  extraFields?: Record<string, string>;
}

/** One admin-defined item and what a single copy of it is worth, in gp. */
export interface PriceTableEntry {
  name: string;
  value: number;
}

/**
 * A single priced line on a gp competition submission. `unitValue` is a
 * snapshot of the price table at submission time, so correcting a price later
 * does not silently rewrite history. Use the recompute path to re-price.
 */
export interface DropLine {
  name: string;
  quantity: number;
  unitValue: number;
  lineValue: number;
}

/**
 * Running totals for one player in a gp competition, stored as a map on the
 * Event row keyed by discordId. Derived from the EventSubmissions table, which
 * remains the source of truth.
 */
export interface GpParticipant {
  rsn: string;
  submissionCount: number;
  totalValue: number;
  lastSubmissionAt: number;
}

/**
 * One gp competition submission. Lives in its own table rather than on the
 * Event row: a clan-sized competition (100 players x 15 kills, itemized) runs
 * past DynamoDB's 400KB per-item limit.
 */
export interface EventSubmission {
  eventId: string;
  /** The event's short id, copied onto rows written since it was added. */
  eventShortId?: number;
  submissionId: string;
  discordId: string;
  rsn: string;
  imgurUrl: string;
  timestamp: number;
  lines: DropLine[];
  submissionValue: number;
  /**
   * Set on a boss killcount submission where the member also claimed one of the
   * event's designated prize items, which qualifies them without finishing the
   * full kill requirement.
   */
  prizeItem?: string;
  /**
   * Turkey Trot rows only. A row is either one player's entry for one drop
   * position (`status` through `denyReason`) or that player's summary row
   * (`seq` through `updatedAt`). The shape is `TrotEntry` / `TrotSummary` in
   * `eventTypes/turkeyTrot/types.ts`.
   */
  status?: 'pending' | 'approved' | 'denied';
  position?: number;
  dropName?: string;
  approvalId?: string;
  pendingAt?: number;
  decidedAt?: number;
  decidedBy?: string;
  denyReason?: string;
  seq?: number;
  iconId?: number;
  color?: string;
  progress?: number;
  progressAt?: number;
  updatedAt?: number;
}

export type TrotEntryStatus = 'pending' | 'approved' | 'denied';

/**
 * Turkey Trot shared contract. Players race through up to 26 fixed drops. An entry is one player's submission for
 * one position. Progress is the longest run of approved positions starting at 1.
 *
 * Storage: the EventSubmissions table, one row per (event, player, position) plus one summary row per (event, player).
 *   entry row   submissionId = `${discordId}#${position padded to 2}`   e.g. 123#07
 *   summary row submissionId = `${discordId}#00`
 */
export interface TrotEntry {
  eventId: string;
  /** The event's short id, copied onto rows written since it was added. */
  eventShortId?: number;
  submissionId: string;
  discordId: string;
  rsn: string;
  position: number;
  dropName: string;
  status: TrotEntryStatus;
  approvalId: string;
  pendingAt: number;
  imgurUrl?: string;
  /** When an admin decided. Not used for any race time: pendingAt is the submission time. */
  decidedAt?: number;
  decidedBy?: string;
  /** Text of the deny reason chosen by the admin. */
  denyReason?: string;
}

export interface TrotSummary {
  eventId: string;
  /** The event's short id, copied onto rows written since it was added. */
  eventShortId?: number;
  submissionId: string;
  discordId: string;
  rsn: string;
  /** Join order within the event, from a counter. Sheet row is seq + 1. */
  seq: number;
  /** 1..50, from seq. Picks the turkey icon and the sheet colour. */
  iconId: number;
  /** Accent colour of the icon, `#rrggbb`. */
  color: string;
  progress: number;
  /** When the current progress was reached: the latest approval among positions 1..progress. 0 at progress 0. */
  progressAt: number;
  updatedAt: number;
}

/** The two alternatives at a branching tile. */
export type BranchPath = 'A' | 'B';

/**
 * One tile on a tile race board. `stopping` comes from an `S` suffix on the
 * number in the config (`20S.`) and forces a team to halt there however far a
 * roll would otherwise carry them.
 *
 * `path` comes from an `A` or `B` suffix (`14A.`). Two tiles sharing a number
 * with different paths are alternatives, not consecutive positions: a team
 * travels one of them and both lead to the same following tile.
 */
export interface TileRaceTile {
  number: number;
  stopping: boolean;
  description: string;
  path?: BranchPath;
}

/**
 * One team's live position. Stored in a map keyed by `channelId` so a roll can
 * be applied with a single conditional write to `teams.<channelId>`.
 *
 * `consumedProofMessageId` is the attachment already spent on a roll. The
 * double-roll guard compares against it, which also means a roll that failed to
 * commit leaves the proof usable for a retry.
 */
export interface TileRaceTeam {
  name: string;
  channelId: string;
  /**
   * Index into the board's derived steps, not into `Event.tiles`. The two match
   * on a board with no branches; where a number has an A and a B tile, both
   * occupy one step.
   */
  stepIndex: number;
  loop: number;
  consumedProofMessageId?: string;
  lastRollAt?: number;
  /**
   * The positions the team last advanced. Only meaningful when the event sets
   * `noRepeatRoll`, where it is the value the next roll must avoid. This is the
   * distance actually travelled, so a 3 truncated to 2 by a stopping tile blocks
   * a 2. Tracked per team so one team's roll does not constrain another's.
   */
  lastRoll?: number;
  /**
   * The path this team takes at the next branch, set by `/choosepath`. While the
   * team stands on a branch step this is the path it is committed to and cannot
   * be changed; it clears once the paths merge back together.
   */
  branch?: BranchPath;
  /**
   * Roll-to-start races only. Absent or false means the team has not yet rolled
   * its way onto the board; the first roll flips it true and lands the team on
   * the tile its roll reached. Absent on a normal race, where teams begin on
   * tile 1 and are treated as already started.
   */
  started?: boolean;
  /**
   * Tile race only: the A1 cell this team's tile is mirrored to in the event's
   * Google Sheet, e.g. `B2` or `Sheet1!B2`. Absent when no sheet is configured.
   */
  sheetCell?: string;
}

/** Append-only audit of every roll, so a roll that failed to announce is still recoverable. */
export interface TileRaceRoll {
  teamChannelId: string;
  teamName: string;
  discordId: string;
  /** The value the dice produced. */
  roll: number;
  /**
   * Positions actually advanced. Lower than `roll` when a stopping tile cut the
   * movement short, and it is this value that `noRepeatRoll` remembers.
   */
  stepsTaken: number;
  fromStepIndex: number;
  toStepIndex: number;
  fromLoop: number;
  toLoop: number;
  /** True when a stopping tile cut the movement short. */
  stopped: boolean;
  /** The branch travelled, when the roll ended on a branching tile. */
  path?: BranchPath;
  proofMessageId: string;
  /** True when an admin rolled without a proof attachment present. */
  adminOverride?: boolean;
  timestamp: number;
}

export interface Event {
  id: string;
  eventShortId?: number;
  kind?: EventKind;
  name: string;
  title?: string;
  date: number;
  startDate?: number;
  endDate?: number;
  submissionEndDate?: number;
  points: number;
  host: string;
  attendeeRsns: string[];
  attendeeDiscordIds: string[];
  winnersNoBonus: string[];
  winnersWithBonus: string[];
  status?: string;
  channels?: string[];
  allowingImageSubmissions?: boolean;
  submittedDrops?: EventDrop[];
  createdBy?: string;
  createdAt?: number;
  gpDirection?: GpDirection;
  requiredSubmissions?: number;
  priceTable?: PriceTableEntry[];
  /**
   * Boss killcount events only: items that let a member stop short of the kill
   * requirement and still be counted as complete.
   */
  prizeItems?: string[];
  announcementChannelId?: string;
  participants?: Record<string, GpParticipant>;
  /** Tile race only: the ordered board. Numbered contiguously from 1. */
  tiles?: TileRaceTile[];
  /** Tile race only: live team state, keyed by the team's channel id. */
  teams?: Record<string, TileRaceTeam>;
  /** Tile race only: inclusive dice bounds. */
  diceMin?: number;
  diceMax?: number;
  /**
   * Tile race only: when true, a team cannot roll the same value twice in a row.
   * With 1-3, a team that rolls a 1 next rolls from {2, 3}.
   */
  noRepeatRoll?: boolean;
  /** Tile race only: a role allowed to roll on any team's behalf. */
  captainRoleId?: string;
  /**
   * Tile race only: when true, teams begin off the board and roll to get on, so a
   * first roll of N lands on tile N. Off by default, where teams start on tile 1
   * and the first roll advances forward from there.
   */
  rollToStart?: boolean;
  /**
   * Tile race only. When false or absent, any member of the team channel may roll
   * an image. When true, only the member who posted it or a `captainRoleId`
   * holder may. Either way a roll consumes its image, so a fresh one is needed
   * before the next roll.
   */
  requireProofPoster?: boolean;
  /**
   * Tile race only: when true, a position past loop 1 reports how many cycles
   * the team has completed. Off by default, so positions read as a tile number.
   */
  showCycles?: boolean;
  /** Tile race only: append-only roll audit. */
  rollLog?: TileRaceRoll[];
  /**
   * Tile race only: Google Sheet id each roll mirrors the team's tile into. Set
   * together with the per-team `sheetCell`. Absent when no sheet is configured.
   */
  spreadsheetId?: string;
  /**
   * Tile race only: when true, positions shown to players and mirrored to the
   * sheet use a linearized tile number, where the two branch paths are laid out
   * one after the other (path B follows path A) instead of sharing numbers. The
   * stored board keeps its A/B numbering; this changes only what is displayed.
   */
  linearizeDisplay?: boolean;
  /**
   * Temporary migration aid: the legacy Mongo `_id` (ObjectId hex) this event
   * came from, used to reconcile member event lists after events are migrated
   * with fresh UUID ids. Absent on KB2-native events; safe to drop later.
   */
  legacyId?: string;
  /** Turkey Trot only: ordered drop names, 1 to 26. Position is index + 1. */
  trotDrops?: string[];
  /** Turkey Trot only: sheet tab the progress rows are written to. Defaults to `Progress`. */
  trotTab?: string;
  /** Turkey Trot only: text that must appear in each screenshot next to the RSN. */
  eventCode?: string;
  /** Turkey Trot only: DM a player when their submission is rejected. Missing means true. */
  notifyOnReject?: boolean;
  /** Approval-based events: role pinged on each approval post. Missing: nobody is pinged. */
  verifierRoleId?: string;
}

export interface EventBridgeConfig {
  ruleArn: string;
  ruleName: string;
  cronExpression: string;
  targetId: string;
}

// Source type is Date for both dates; DynamoDB stores them as a string or epoch ms.
export interface LaunchParams {
  startDate: number | string;
  endDate: number | string;
  eventBridge?: EventBridgeConfig;
}

export interface BountyItem {
  claimNumber: number;
  itemName: string;
  difficulty: number;
  points?: number;
}

export interface ClaimedData {
  discordId: string;
  discordTag: string;
  rsn: string;
  claimed: BountyItem[];
}

export interface CustomBountyConfig {
  duration?: number;
  repeatInterval?: 'daily' | 'weekly' | 'monthly';
  maxClaims?: number;
  requirements?: string[];
  /** How many players can win a rolling bounty (default 1). */
  winners?: number;
}

/** A player who collected every item on a rolling bounty, in finishing order. */
export interface RollingWinner {
  discordId: string;
  rsn: string;
  place: number;
  wonAt: number;
}

export interface Bounty {
  id: string;
  name: string;
  available: BountyItem[];
  passcodes: string[];
  shouldRun: boolean;
  isMonthly: boolean;
  hasFirstToAll: boolean;
  launchParams?: LaunchParams;
  claims: ClaimedData[];
  priorClaims: ClaimedData[];
  /**
   * The effective prize for the current cycle (what gets displayed and awarded).
   * Resolved from `temporaryPrize ?? basePrize` and kept in sync by launches and
   * `/updatebountyprize`.
   */
  prize?: string;
  /**
   * The permanent default prize. Each new cycle rolls with this prize unless a
   * temporary override was set for the running cycle.
   */
  basePrize?: string;
  /**
   * A one-cycle prize override. Set via `/updatebountyprize` (default target);
   * cleared each time the bounty rolls a new cycle.
   */
  temporaryPrize?: string;
  /**
   * How the prize winner is drawn. `weighted` (default) gives each claimant one
   * entry per claim; `flat` gives each claimant a single entry regardless of
   * how many items they claimed. Also drives the winner-wheel box sizes.
   */
  prizeDecisionStyle?: 'weighted' | 'flat';
  customConfig?: CustomBountyConfig;
  type: 'monthly' | 'weekly' | 'daily' | 'custom' | 'rolling';
  previouslyReleased?: string[];
  slotDifficulties?: number[];
  // A permanent bounty is a standalone list holding a single tier-8 item,
  // claimable once per member, ever, for a bounty point (and the prize, if one
  // is set). `active` enables/disables it (an admin flips it on the row). When
  // `includeUnderMonthlyBounty` is true it is appended to each monthly launch
  // under a "Permanent Bounties List" heading. With `endsOnFirstClaim` the
  // first approved claim wins and sets `active` back to false.
  isPermanent?: boolean;
  active?: boolean;
  includeUnderMonthlyBounty?: boolean;
  endsOnFirstClaim?: boolean;
  // A rolling bounty lists every item at once (all tier 11), launches once, and
  // is won by the first player to collect all of them; `customConfig.winners`
  // allows later places. It closes to claims once every place is filled.
  rollingWinners?: RollingWinner[];
}

// Renamed from BountyItem in ongoingBountySchema.ts to avoid clashing with the Bounty item above.
export interface OngoingBountyItem {
  claimNumber: number;
  itemName: string;
  difficulty: number;
}

export interface OngoingBounty {
  id: string;
  ongoing: Bounty;
  name: string;
  bountyId: string;
  howMany: number;
  currentlyListed: OngoingBountyItem[];
  bountyMessageId: string;
  passwordMessageId: string;
  claimsMessageId: string;
  shouldDeletePriorMessage: boolean;
  eventBridge: {
    ruleArn: string;
    ruleName: string;
    cronExpression: string;
    targetId: string;
  };
  progress?: number;
  participants?: string[];
  startTime: string;
  status?: string;
  currentApprovalId?: string;
  schedulerScheduleName?: string;
  /** Password posted for the current cycle; rolling bounties reuse the monthly bounty's. */
  password?: string;
}

export interface BountyHistoryEntry {
  id: string;
  bountyId: string;
  bountyName: string;
  launchedAt: number;
  endedAt: number;
  items: BountyItem[];
  claims: ClaimedData[];
  prize?: string;
  winnerDiscordId?: string;
  winnerRsn?: string;
  /** Every finishing place for a rolling bounty; the first is also winnerDiscordId/winnerRsn. */
  rollingWinners?: RollingWinner[];
  entriesCount: number;
  approvedBy: string;
  /** When the winner post went out, so a retried launch does not repost it. */
  winnerAnnouncedAt?: number;
}

export interface UnknownParticipant {
  id: string;
  eventId: string;
  attendeeRsns: string[];
  eventShortId?: number;
}

export interface KudosMessage {
  id?: string;
  date: string;
  messageId: string;
  channelId: string;
  kudosGiven: {
    recipientRsn: string;
    giverRsn: string;
    timestamp: number;
  }[];
  senderId?: string;
  receiverId?: string;
  content?: string;
  points?: number;
  timestamp?: string;
}

export interface SplitImage {
  splitId: string;
  discordId: string;
  rsn: string;
  date: string;
  itemValue: number;
  totalPeople: number;
  splitPerPerson: number;
  imageUrls: string[];
  approved: boolean;
  approvedBy?: string;
  approvedAt?: number;
  id?: string;
  originalImage?: string;
  splits?: Array<{
    path: string;
    position: {
      x: number;
      y: number;
    };
  }>;
  config?: {
    columns: number;
    rows: number;
    width: number;
    height: number;
  };
  status?: string;
  timestamp?: string;
}

export interface EmbedConfiguration {
  color: string;
  showProofLinks: boolean;
  maxDisplayEntries: number;
  includeTimestamps: boolean;
  customFooter?: string;
}

export interface RankingConfiguration {
  sortBy: 'score' | 'time';
  order: 'asc' | 'desc';
  allowTies: boolean;
  isTimeCategory: boolean;
}

export type RequiredKingdomMembers =
  | 'solo'
  | 'min2'
  | 'min3'
  | 'min4'
  | 'min5'
  | 'all';

export interface LeaderboardSubmission {
  rsn: string;
  discordId: string;
  value: string;
  timestamp: number;
  proofUrl: string;
  memberStatus: 'active' | 'frozen';
  isVisible: boolean;
  /**
   * When set, this submission was made by a group. `discordId` / `rsn` above
   * identify the primary submitter; every entry in `additionalPlayers` is
   * attributed alongside on the visible board and gets its own
   * MemberLeaderboardParticipation record.
   */
  additionalPlayers?: Array<{ discordId: string; rsn: string }>;
  /**
   * Distinct Kingdom members on the entry who currently count toward the
   * category's requirement. Recounted when a listed member freezes, returns,
   * leaves, or joins with a listed RSN; absent on entries not yet recounted.
   */
  kingdomMemberCount?: number;
}

export interface Leaderboard extends Record<string, unknown> {
  id?: string;
  category: string;
  name: string;
  imageUrl: string;
  discordMessageId: string;
  embedUrl: string;
  channelId: string;
  guildId: string;
  submissions: LeaderboardSubmission[];
  embedConfig: EmbedConfiguration;
  status: 'active' | 'inactive';
  createdAt: number;
  lastUpdated: number;
  rankingRules: RankingConfiguration;
  minScore?: number;
  maxScore?: number;
  displayOrder?: number;
  /**
   * When true, /leaderboardsubmit requires an `additionalplayers` option and
   * every listed RSN must be a member and not frozen. When false or absent,
   * only the primary submitter is recorded. Defaults to false.
   */
  isGroupCategory?: boolean;
  /**
   * How many members of a submission must be active, non-frozen Kingdom
   * members. 'solo' = submitter only (no additionalplayers); 'min2' through
   * 'min5' = at least that many total including the submitter; 'all' = any
   * group size, but everyone listed must be a Kingdom member. Backfilled to
   * 'solo' on the next submission when absent.
   */
  requiredKingdomMembers?: RequiredKingdomMembers;
  /**
   * When true, a submission stays on the board even while one of its members
   * is frozen/inactive. When false or absent (default), a submission is hidden
   * while any member is frozen and restored once all are active again.
   */
  allowFrozenMembers?: boolean;
}

export interface MemberLeaderboardParticipation {
  discordId: string;
  category: string;
  rsn: string;
  hasSubmissions: boolean;
  lastSubmissionDate: number;
  currentStatus: 'active' | 'frozen' | 'left';
}

export interface ApprovalRequest {
  approvalId: string;
  userId: string;
  command: string;
  status:
    | 'PENDING'
    | 'AWAITING_RESPONSE'
    | 'AWAITING_SECOND_APPROVAL'
    | 'PROCESSING_APPROVAL'
    | 'PROCESSING_DENIAL'
    | 'APPROVED'
    | 'DENIED'
    | 'COMPLETED'
    | 'DENIED_COMPLETED'
    | 'EXPIRED'
    | 'ERROR';
  createdAt: number;
  expiresAt: number;
  messageId?: string;
  channelId?: string;
  /**
   * Message id of the record log posted to admin-logs at submission. On
   * completion this message is edited in place to append the admin action, so
   * the request + proof image are never posted to admin-logs twice.
   */
  adminLogMessageId?: string;
  /**
   * Epoch ms after which the hourly cleanup deletes the completed/denied
   * approval message from the admin-approvals room (24h after completion).
   */
  messageCleanupAt?: number;
  /**
   * The admin warned that approving this application would pass the trial
   * limit, and when; their next Approve press within 10 minutes goes through.
   */
  capacityWarnedBy?: string;
  capacityWarnedAt?: number;
  originalData: any;
  approvalOptions: any;
  imageUrls?: string[];
  respondedAt?: number;
  completedAt?: number;
  errorMessage?: string;
  /**
   * Dual-approval tracking. Commands that require two separate admins record the
   * first approver here and stay in AWAITING_SECOND_APPROVAL until a different
   * admin approves.
   */
  firstApproverId?: string;
  firstApproverTag?: string;
  firstApprovedAt?: number;
  secondApproverId?: string;
  secondApproverTag?: string;
  /**
   * Message id of the "approvals reset" notice posted when a bounty slate is
   * rerolled after an approval. Deleted once the request is finalized.
   */
  resetNoticeMessageId?: string;
}

export type TrialVote = 'recommend' | 'notrecommend' | 'nopreference';
export type TrialStatus = 'ACTIVE' | 'ACCEPTED' | 'REJECTED' | 'DELAYED';

/**
 * The one-per-trial row (`entryId` = `SUMMARY`). `startedAt` is only set on this
 * row, so the DiscordIdIndex GSI contains summary rows and never comment rows.
 */
export interface TrialSummary {
  trialId: string;
  entryId: 'SUMMARY';
  discordId: string;
  rsn: string;
  startedAt: number;
  endsAt: number;
  /** When the trial period closed to the admin decision (override or timer); 0 while still running. */
  endedAt?: number;
  status: TrialStatus;
  discussionThreadId: string;
  logsThreadId: string;
  logsMessageId: string;
  /** Latest vote per member, so a re-vote replaces rather than double-counts. */
  votesByDiscordId: Record<string, TrialVote>;
  /** Stable per-trial commenter number, assigned on a member's first comment. */
  commenterLabels: Record<string, number>;
  /** Jump link to each member's most recent entry, for the back-link chain. */
  lastEntryLinkByDiscordId: Record<string, string>;
  /** Admin-logs `<RSN> Trial Decision` thread holding this trial's latest decision. */
  decisionThreadId?: string;
  /**
   * `OPEN` while the trial is running and absent once it is decided, so the
   * sparse OpenTrialsIndex (sorted by `endsAt`) lists only running trials.
   */
  openTrial?: 'OPEN';
  /**
   * The collapsed admin-approvals decision prompt and when the approval cleanup
   * deletes it (24h after the decision, like other finished approvals).
   */
  decisionMessageId?: string;
  decisionChannelId?: string;
  decisionMessageCleanupAt?: number;
  /** Link to the member's most recent earlier trial record, and the RSN they had then. */
  previousTrialLink?: string;
  previousTrialRsn?: string;
  /** Member who referred the trialist on their application, when one was named. */
  referrerRsn?: string;
  referrerDiscordId?: string;
}

/** One anonymous comment (`entryId` = `COMMENT#<timestamp>#<shortUuid>`). */
export interface TrialComment {
  trialId: string;
  entryId: string;
  discordId: string;
  commenterLabel: number;
  comment: string;
  imageUrls: string[];
  vote?: TrialVote;
  submittedAt: number;
  messageId: string;
  messageLink: string;
  previousMessageLink?: string;
}

/**
 * An in-progress or rejected application. Created on the first `/apply`
 * (the formatting-acknowledgement gate, `hasUsedApplyCommand`) with no thread
 * yet. On denial it is upgraded with a `<RSN> Application` forum thread and the
 * submission data. Removed on approval or `/closeapplication`. A member row is
 * only created once the application is approved.
 */
export interface Applicant {
  discordId: string;
  rsn: string;
  discordTag: string;
  /**
   * True once the user has run `/apply` and been shown the formatting guidance.
   * Gates the second `/apply` (which actually submits) so a member row is never
   * created just to track the first use.
   */
  hasUsedApplyCommand?: boolean;
  /** The `<RSN> Application` forum thread id, present only after a denial. */
  threadId?: string;
  /** admin-logs record for this application, edited when the application closes. */
  adminLogMessageId?: string;
  /** Thread on the admin-logs record where this application's follow-up actions are logged. */
  logThreadId?: string;
  /** The original `/apply` submission data, replayed to create the member on approval. Present only after a denial. */
  applicationData?: Record<string, unknown>;
  createdAt: number;
}

/**
 * One applicant waiting for a trial spot (PK `discordId`). The list is ordered
 * by `joinedAt`; sending someone to the back resets it.
 */
export interface WaitlistEntry {
  discordId: string;
  rsn: string;
  joinedAt: number;
  /** Set while they hold an invite to apply; cleared when it lapses. */
  invitedAt?: number;
  inviteExpiresAt?: number;
  /** Invites that lapsed without an application; a second one removes them. */
  missedInvites?: number;
}

/**
 * A feature gate for A/B rollouts and timed cutovers. A gate is "on" when
 * `enabled === true`, or (when `enabled` is unset) once `now >= activeFrom`.
 * An explicit `enabled === false` is a kill switch that stays off regardless of
 * the date. Gates only change which code path runs going forward - they never
 * mutate existing records or reconcile ranks on their own.
 */
export interface FeatureGate {
  gateName: string;
  /** Manual override: true forces on, false forces off. */
  enabled?: boolean;
  /** Epoch ms; the gate turns on automatically at/after this time when `enabled` is unset. */
  activeFrom?: number;
  /** Optional human note describing what the gate controls. */
  description?: string;
}

/** Counters holds short-id counters plus named items with their own fields. */
export interface CounterItem {
  counterName: string;
  value?: number;
  [field: string]: unknown;
}

export interface Kb2Rows {
  Members: Member;
  Bounties: Bounty;
  Events: Event;
  OngoingBounties: OngoingBounty;
  UnknownParticipants: UnknownParticipant;
  KudosMessages: KudosMessage;
  SplitImages: SplitImage;
  Leaderboards: Leaderboard;
  MemberLeaderboardParticipation: MemberLeaderboardParticipation;
  ApprovalRequests: ApprovalRequest;
  BountyHistory: BountyHistoryEntry;
  Counters: CounterItem;
  EventSubmissions: EventSubmission | TrotEntry | TrotSummary;
  Trials: TrialSummary | TrialComment;
  Applicants: Applicant;
  Waitlist: WaitlistEntry;
  FeatureGates: FeatureGate;
}
