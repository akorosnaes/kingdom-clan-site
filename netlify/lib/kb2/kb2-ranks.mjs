// The bot's rank requirements and accolade tiers, copied from KingdomBotDev
// (packages/kingdom-bot/src/dictionaries/rank.ts: RanksList, RankProgression, EARNED_RANK_PROGRESSION;
//  dictionaries/accolades.ts: AccoladeList). Recopy when the bot changes them. -1 means no requirement.
// Used by kb2-rank.mjs. Display fields (icons, role ids, perks) are left out.

/** @typedef {{ activeMembership: number, accolades: number, events: number, totalPoints: number, totalLvl: number, ehc: number, bounties: number, requiredAccolades: string[], rankNumber: number }} RankRequirements */

/** Every rank that has requirements, lowest first. A member qualifies for the highest one they meet, up to Rank 7. */
export const RANK_ORDER = ["Guest", "Trialist", "Clan Mate", "Rank 1", "Rank 2", "Rank 3", "Rank 4", "Rank 5", "Rank 6", "Rank 7"];

/** Ranks given by hand with /updateuser. They are never earned and never have a next rank. */
export const ADMIN_RANKS = ["Legacy", "Community Leader", "Officer", "Owner"];

/** The ranks earned by progression. Trialist is the first; Rank 7 has no next rank. */
export const EARNED_RANKS = ["Trialist", "Clan Mate", "Rank 1", "Rank 2", "Rank 3", "Rank 4", "Rank 5", "Rank 6", "Rank 7"];

/** @type {Record<string, RankRequirements>} */
export const RANKS = {
  "Guest": { activeMembership: -1, accolades: -1, events: -1, totalPoints: -1, totalLvl: -1, ehc: -1, bounties: -1, requiredAccolades: [], rankNumber: 0 },
  "Trialist": { activeMembership: -1, accolades: -1, events: -1, totalPoints: -1, totalLvl: 1750, ehc: -1, bounties: -1, requiredAccolades: [], rankNumber: 2 },
  "Clan Mate": { activeMembership: 1, accolades: -1, events: 1, totalPoints: -1, totalLvl: 1750, ehc: -1, bounties: -1, requiredAccolades: [], rankNumber: 4 },
  "Rank 1": { activeMembership: 2, accolades: 3, events: 4, totalPoints: 7, totalLvl: 1750, ehc: -1, bounties: 3, requiredAccolades: [], rankNumber: 6 },
  "Rank 2": { activeMembership: 3, accolades: 7, events: 7, totalPoints: 20, totalLvl: 1750, ehc: -1, bounties: 8, requiredAccolades: [], rankNumber: 8 },
  "Rank 3": { activeMembership: 5, accolades: 20, events: 14, totalPoints: 54, totalLvl: 2000, ehc: 1100, bounties: 13, requiredAccolades: [], rankNumber: 10 },
  "Rank 4": { activeMembership: 7, accolades: 40, events: 20, totalPoints: 95, totalLvl: 2000, ehc: 1500, bounties: 18, requiredAccolades: ["COX 50", "TOB 50", "TOA 50"], rankNumber: 12 },
  "Rank 5": { activeMembership: 10, accolades: 65, events: 28, totalPoints: 141, totalLvl: 2200, ehc: 2000, bounties: 30, requiredAccolades: ["Elite CA", "Diary", "Collector Steel"], rankNumber: 14 },
  "Rank 6": { activeMembership: 13, accolades: 90, events: 30, totalPoints: 191, totalLvl: 2300, ehc: 2000, bounties: 35, requiredAccolades: ["Master CA", "Diary", "Soul of Cinder", "Collector Black"], rankNumber: 16 },
  "Rank 7": { activeMembership: 16, accolades: 120, events: 35, totalPoints: 247, totalLvl: 2376, ehc: 2500, bounties: 40, requiredAccolades: ["Maxed", "Grandmaster CA", "Collector Adamant", "Soul of Cinder", "Radiant", "Awakened", "Champion's", "COX 500", "TOB 500", "TOA 500"], rankNumber: 18 },
  "Legacy": { activeMembership: -1, accolades: -1, events: -1, totalPoints: -1, totalLvl: -1, ehc: -1, bounties: -1, requiredAccolades: [], rankNumber: 20 },
  "Community Leader": { activeMembership: -1, accolades: -1, events: -1, totalPoints: -1, totalLvl: -1, ehc: -1, bounties: -1, requiredAccolades: [], rankNumber: 22 },
  "Officer": { activeMembership: -1, accolades: -1, events: -1, totalPoints: -1, totalLvl: -1, ehc: -1, bounties: -1, requiredAccolades: [], rankNumber: 24 },
  "Owner": { activeMembership: -1, accolades: -1, events: -1, totalPoints: -1, totalLvl: -1, ehc: -1, bounties: -1, requiredAccolades: [], rankNumber: 26 },
};

/** Accolade name to its role id and the id of the tier below it. Holding a tier counts as holding every tier under it. */
/** @type {Record<string, { id: string, prevId: string }>} */
export const ACCOLADES = {
  "5 Pets": { id: "741338775912710254", prevId: "" },
  "10 Pets": { id: "741338774893756617", prevId: "741338775912710254" },
  "15 Pets": { id: "782093821831020574", prevId: "741338774893756617" },
  "20 Pets": { id: "741338774536978433", prevId: "782093821831020574" },
  "25 Pets": { id: "949892410807291906", prevId: "741338774536978433" },
  "30 Pets": { id: "949892614080049183", prevId: "949892410807291906" },
  "35 Pets": { id: "1001558862014468176", prevId: "949892614080049183" },
  "40 Pets": { id: "1001559138477809784", prevId: "1001558862014468176" },
  "45 Pets": { id: "1001559305679552632", prevId: "1001559138477809784" },
  "50 Pets": { id: "1047695264166719518", prevId: "1001559305679552632" },
  "55 Pets": { id: "1047695356684664943", prevId: "1047695264166719518" },
  "60 Pets": { id: "1293743504643854366", prevId: "1047695356684664943" },
  "65 Pets": { id: "1293743550059646976", prevId: "1293743504643854366" },
  "70 Pets": { id: "1293743630439419966", prevId: "1293743550059646976" },
  "75 Pets": { id: "1378056549259411517", prevId: "1293743630439419966" },
  "80 Pets": { id: "1378056785868357633", prevId: "1378056549259411517" },
  "85 Pets": { id: "1378056842294591508", prevId: "1378056785868357633" },
  "90 Pets": { id: "1378056880810623096", prevId: "1378056842294591508" },
  "95 Pets": { id: "1378056936737476708", prevId: "1378056880810623096" },
  "100 Pets": { id: "1378056973668323399", prevId: "1378056936737476708" },
  "Collector Bronze": { id: "1378058181284069446", prevId: "" },
  "Collector Iron": { id: "1378058314956411002", prevId: "1378058181284069446" },
  "Collector Steel": { id: "1378058383080423485", prevId: "1378058314956411002" },
  "Collector Black": { id: "1378058448574353549", prevId: "1378058383080423485" },
  "Collector Mithril": { id: "1378058514722848919", prevId: "1378058448574353549" },
  "Collector Adamant": { id: "1378058598428577883", prevId: "1378058514722848919" },
  "Collector Rune": { id: "1378058674248876084", prevId: "1378058598428577883" },
  "Collector Dragon": { id: "1378059906271412274", prevId: "1378058674248876084" },
  "Collector Gilded": { id: "1378059964307734578", prevId: "1378059906271412274" },
  "Hard CA": { id: "959282780674596864", prevId: "" },
  "Elite CA": { id: "959265345842065468", prevId: "959282780674596864" },
  "Master CA": { id: "959265134461743124", prevId: "959265345842065468" },
  "Grandmaster CA": { id: "959263622717116416", prevId: "959265134461743124" },
  "Clues Beginner": { id: "1019268799838560277", prevId: "" },
  "Clues Easy": { id: "741338769948540988", prevId: "" },
  "Clues Medium": { id: "1019268839592169502", prevId: "" },
  "Clues Hard": { id: "1019268926225530950", prevId: "" },
  "Clues Elite": { id: "741338746611564656", prevId: "" },
  "Clues Master": { id: "741338767897395361", prevId: "" },
  "Maxed": { id: "741338773929066628", prevId: "1455240288657346834" },
  "2000": { id: "741338772003618868", prevId: "" },
  "2100": { id: "1455239919508127960", prevId: "741338772003618868" },
  "2200": { id: "741338772788215849", prevId: "1455239919508127960" },
  "2300": { id: "1455240288657346834", prevId: "741338772788215849" },
  "LMS 50": { id: "741339323047346268", prevId: "" },
  "LMS 100": { id: "741339320635621477", prevId: "741339323047346268" },
  "COX 50": { id: "1051733700842365048", prevId: "" },
  "COX 100": { id: "1019270240183537725", prevId: "1051733700842365048" },
  "COX 250": { id: "1019270044464730144", prevId: "1019270240183537725" },
  "COX 500": { id: "1019270104841723925", prevId: "1019270044464730144" },
  "COX 1000": { id: "1019270160806322256", prevId: "1019270104841723925" },
  "TOB 50": { id: "1051733746912600114", prevId: "" },
  "TOB 100": { id: "1019271966886215740", prevId: "1051733746912600114" },
  "TOB 250": { id: "1019270320005328937", prevId: "1019271966886215740" },
  "TOB 500": { id: "1019270360480366672", prevId: "1019270320005328937" },
  "TOB 1000": { id: "1019270398627545139", prevId: "1019270360480366672" },
  "TOA 50": { id: "1051733776205619210", prevId: "" },
  "TOA 100": { id: "1019270463047876728", prevId: "1051733776205619210" },
  "TOA 250": { id: "1019270498758180865", prevId: "1019270463047876728" },
  "TOA 500": { id: "1019270546577445036", prevId: "1019270498758180865" },
  "TOA 1000": { id: "1019270579351728178", prevId: "1019270546577445036" },
  "TFA 50": { id: "1557418010807902280", prevId: "" },
  "TFA 100": { id: "1557418221790040148", prevId: "1557418010807902280" },
  "TFA 250": { id: "1557418242585403532", prevId: "1557418221790040148" },
  "TFA 500": { id: "1557418284847210536", prevId: "1557418242585403532" },
  "TFA 1000": { id: "1557418266840928280", prevId: "1557418284847210536" },
  "Soul of Cinder": { id: "741338776651038852", prevId: "" },
  "Awakened": { id: "1135653378953855087", prevId: "" },
  "Radiant": { id: "1378057479413305376", prevId: "" },
  "Empty Lord": { id: "1557412006204669962", prevId: "" },
  "Champion's": { id: "741338777364201556", prevId: "" },
  "Diary": { id: "741339316730593301", prevId: "" },
};
