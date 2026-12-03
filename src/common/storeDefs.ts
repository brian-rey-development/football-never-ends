import { keys } from "@fne/kernel";
import type { DraftBoard } from "./draftBoard.ts";
import type { Executive } from "./executiveTypes.ts";
import type { GmTask, GmTaskWithoutKey } from "./officeTypes.ts";
import type { AllStars } from "./types/allStar.ts";
import type { Awards } from "./types/awards.ts";
import type {
	CollegeRoster,
	CollegeSeason,
	CollegeTeam,
	CollegeWeek,
} from "@fne/college";
import type {
	DraftLotteryResult,
	DraftPick,
	DraftPickWithoutKey,
} from "./types/draft.ts";
import type { EventBBGM, EventBBGMWithoutKey } from "./types/events.ts";
import type {
	Game,
	HeadToHead,
	ScheduleGame,
	ScheduleGameWithoutKey,
} from "./types/game.ts";
import type {
	GameAttributesLeague,
	GameAttributesLeagueWithHistory,
	GameAttributeWithHistory,
	GameAttributeKey,
	ScheduledEvent,
	ScheduledEventWithoutKey,
} from "./types/gameAttributes.ts";
import type { Message, MessageWithoutKey } from "./types/messages.ts";
import type { Negotiation } from "./types/contract.ts";
import type {
	Player,
	PlayerFeat,
	PlayerFeatWithoutKey,
	PlayerWithoutKey,
} from "./types/player.ts";
import type { PlayoffSeries } from "./types/playoffs.ts";
import type { SavedTrade, SavedTradingBlock, Trade } from "./types/trade.ts";
import type { SeasonLeaders } from "./types/league.ts";
import type {
	Team,
	TeamSeason,
	TeamSeasonWithoutKey,
	TeamStats,
	TeamStatsWithoutKey,
} from "./types/team.ts";

/**
 * The only place that lists the IndexedDB object stores of a league. The `LeagueDB` type, the creation of a new league database, the cache, the export screen and the league file importer are all derived from this table, so a new store is one entry here plus one migration in `src/worker/db/migrations` for databases created before it.
 */

// A league file is exported in sections, each one a checkbox on the export screen. A store goes to the file when any of its sections is checked.
export const EXPORT_SECTIONS = [
	"players",
	"teamsBasic",
	"teams",
	"headToHead",
	"schedule",
	"draftPicks",
	"leagueSettings",
	"gameState",
	"newsFeedTransactions",
	"newsFeedOther",
	"games",
] as const;

export type ExportSection = (typeof EXPORT_SECTIONS)[number];

type KeyPath = string | readonly string[];

type IndexDef = {
	keyPath: KeyPath;
	multiEntry?: true;
	unique?: true;
};

// An index the cache keeps in memory. It is not an IndexedDB index, even when it has a similar key.
type CacheIndexDef = {
	key: readonly [string, ...string[]];

	// Like in IndexedDB, the key is an array and the row is indexed under each value in it. Only for single field keys.
	multiEntry?: true;

	unique?: true;

	// The same index in IndexedDB is unique, so a duplicate key would make every flush fail. When this is true, writing a duplicate to the cache throws instead. Not all unique indexes in the cache are like this, because some are only unique because of which rows are in the cache, like teamStatsByPlayoffsTid only having the current season.
	uniqueInDatabase?: true;
};

type CacheDef = {
	pkType: "number" | "string";
	indexes?: Record<string, CacheIndexDef>;

	// The cache holds only the rows written since the league opened, because nothing reads the old ones through it. Every other cached store has a loader in Cache.ts.
	startsEmpty?: true;

	// Fetch the rows at a new season even with Auto Save disabled. Needed when the loader filters by season, so rows for future seasons are left out of the cache.
	reloadAtNewSeasonWithoutAutoSave?: true;
};

type FileDef = {
	sections: readonly ExportSection[];

	// By default the store has a description under `leagueParts` in copy.json, which names it on the New League screen. Stores that travel inside another one's description opt out.
	label?: false;
};

type RowSpec = {
	// What IndexedDB holds
	value: unknown;

	// What the cache accepts for a store with auto increment keys, which is the row without its key. Defaults to value.
	input?: unknown;

	// What the cache returns when that is looser than what IndexedDB holds. Defaults to value.
	cached?: unknown;

	// When the key is wider than the key path field, like a setting name that migrations also read after the setting was removed. Defaults to the type of the key path field.
	key?: unknown;
};

// Carries the row types of a store in the table without storing anything at run time
const row = <Spec extends RowSpec>(): { [K in keyof Spec]?: Spec[K] } => ({});

type StoreDef = {
	row: { [K in keyof RowSpec]?: RowSpec[K] };
	keyPath: KeyPath;
	autoIncrement?: true;
	indexes?: Record<string, IndexDef>;
	cache?: CacheDef;

	// The college world has stores of its own, which league files do not carry yet.
	college?: true;
	file?: FileDef;
};

type GameAttributeRow = { key: GameAttributeKey; value: unknown };

// One row per setting, the value typed by its key. A value is stored with its history only when it has one
export type StoredGameAttribute = {
	[K in GameAttributeKey]: {
		key: K;
		value: GameAttributesLeague[K] | GameAttributesLeagueWithHistory[K];
	};
}[GameAttributeKey];

// TypeScript cannot match a generic key to one member of the union above, but the key and value travel together
export const storedGameAttribute = <K extends GameAttributeKey>(
	key: K,
	value:
		| GameAttributesLeague[K]
		| GameAttributeWithHistory<GameAttributesLeague[K]>,
) => ({ key, value }) as StoredGameAttribute;

export const STORE_DEFS = {
	players: {
		row: row<{ value: Player; input: PlayerWithoutKey }>(),
		keyPath: "pid",
		autoIncrement: true,
		indexes: {
			"draft.year, retiredYear": {
				keyPath: ["draft.year", "retiredYear"],
			},
			statsTids: { keyPath: "statsTids", multiEntry: true },
			tid: { keyPath: "tid" },
			hof: { keyPath: "hof" },
			noteBool: { keyPath: "noteBool" },
			srID: { keyPath: "srID" },
			watch: { keyPath: "watch" },
			owedByTids: { keyPath: "owedByTids", multiEntry: true },
		},
		cache: {
			pkType: "number",
			indexes: {
				playersByTid: { key: ["tid"] },
				playersByOwedByTid: { key: ["owedByTids"], multiEntry: true },
				playersByDraftYearRetiredYear: { key: ["draft.year", "retiredYear"] },
			},
		},
		file: { sections: ["players"] },
	},
	awards: {
		row: row<{ value: Awards }>(),
		keyPath: "season",
		cache: { pkType: "number", startsEmpty: true },
		file: { sections: ["players"] },
	},
	teams: {
		row: row<{ value: Team }>(),
		keyPath: "tid",
		cache: { pkType: "number" },
		file: { sections: ["teamsBasic"] },
	},
	gameAttributes: {
		row: row<{
			value: GameAttributeRow;
			key: string;
			input: StoredGameAttribute;
			cached: StoredGameAttribute;
		}>(),
		keyPath: "key",
		cache: { pkType: "string" },
		file: { sections: ["teamsBasic", "leagueSettings", "gameState"] },
	},
	teamSeasons: {
		row: row<{ value: TeamSeason; input: TeamSeasonWithoutKey }>(),
		keyPath: "rid",
		autoIncrement: true,
		indexes: {
			"season, tid": { keyPath: ["season", "tid"], unique: true },
			"tid, season": { keyPath: ["tid", "season"], unique: true },
			noteBool: { keyPath: "noteBool" },
		},
		cache: {
			pkType: "number",
			indexes: {
				teamSeasonsBySeasonTid: {
					key: ["season", "tid"],
					unique: true,
					uniqueInDatabase: true,
				},
				teamSeasonsByTidSeason: {
					key: ["tid", "season"],
					unique: true,
					uniqueInDatabase: true,
				},
			},
		},
		file: { sections: ["teams"], label: false },
	},
	teamStats: {
		row: row<{ value: TeamStats; input: TeamStatsWithoutKey }>(),
		keyPath: "rid",
		autoIncrement: true,
		indexes: {
			"season, tid": { keyPath: ["season", "tid"] },
			tid: { keyPath: "tid" },
		},
		cache: {
			pkType: "number",
			indexes: {
				teamStatsByPlayoffsTid: { key: ["playoffs", "tid"], unique: true },
			},
		},
		file: { sections: ["teams"], label: false },
	},
	headToHeads: {
		row: row<{ value: HeadToHead }>(),
		keyPath: "season",
		cache: { pkType: "number" },
		file: { sections: ["headToHead"] },
	},
	schedule: {
		row: row<{ value: ScheduleGame; input: ScheduleGameWithoutKey }>(),
		keyPath: "gid",
		autoIncrement: true,
		cache: { pkType: "number" },
		file: { sections: ["schedule"] },
	},
	playoffSeries: {
		row: row<{ value: PlayoffSeries }>(),
		keyPath: "season",
		cache: { pkType: "number" },
		file: { sections: ["schedule"] },
	},
	draftPicks: {
		row: row<{ value: DraftPick; input: DraftPickWithoutKey }>(),
		keyPath: "dpid",
		autoIncrement: true,
		cache: {
			pkType: "number",
			indexes: {
				draftPicksBySeason: { key: ["season"] },
				draftPicksByTid: { key: ["tid"] },
			},
		},
		file: { sections: ["draftPicks"] },
	},
	trade: {
		row: row<{ value: Trade }>(),
		keyPath: "rid",
		cache: { pkType: "number" },
		file: { sections: ["gameState"] },
	},
	negotiations: {
		row: row<{ value: Negotiation }>(),
		keyPath: "pid",
		cache: { pkType: "number" },
		file: { sections: ["gameState"] },
	},
	draftLotteryResults: {
		row: row<{ value: DraftLotteryResult }>(),
		keyPath: "season",
		cache: { pkType: "number", startsEmpty: true },
		file: { sections: ["gameState"] },
	},
	messages: {
		row: row<{ value: Message; input: MessageWithoutKey }>(),
		keyPath: "mid",
		autoIncrement: true,
		cache: { pkType: "number", startsEmpty: true },
		file: { sections: ["gameState"] },
	},
	playerFeats: {
		row: row<{ value: PlayerFeat; input: PlayerFeatWithoutKey }>(),
		keyPath: "fid",
		autoIncrement: true,
		cache: { pkType: "number", startsEmpty: true },
		file: { sections: ["gameState"] },
	},
	allStars: {
		row: row<{ value: AllStars }>(),
		keyPath: "season",
		cache: { pkType: "number" },
		file: { sections: ["gameState"] },
	},
	scheduledEvents: {
		row: row<{ value: ScheduledEvent; input: ScheduledEventWithoutKey }>(),
		keyPath: "id",
		autoIncrement: true,
		indexes: { season: { keyPath: "season" } },
		cache: { pkType: "number", reloadAtNewSeasonWithoutAutoSave: true },
		file: { sections: ["gameState"] },
	},
	seasonLeaders: {
		row: row<{ value: SeasonLeaders }>(),
		keyPath: "season",
		cache: { pkType: "number" },
		file: { sections: ["gameState"] },
	},
	savedTrades: {
		row: row<{ value: SavedTrade }>(),
		keyPath: "hash",
		cache: { pkType: "string" },
		file: { sections: ["gameState"] },
	},
	savedTradingBlock: {
		row: row<{ value: SavedTradingBlock }>(),
		keyPath: "rid",
		cache: { pkType: "number" },
		file: { sections: ["gameState"] },
	},
	draftBoards: {
		row: row<{ value: DraftBoard }>(),
		keyPath: "draftYear",
		cache: { pkType: "number" },
		file: { sections: ["gameState"] },
	},
	executives: {
		row: row<{ value: Executive }>(),
		keyPath: "eid",
		autoIncrement: true,
		cache: { pkType: "number" },
		file: { sections: ["gameState"] },
	},
	tasks: {
		row: row<{ value: GmTask; input: GmTaskWithoutKey }>(),
		keyPath: "id",
		autoIncrement: true,
		cache: { pkType: "number" },
		file: { sections: ["gameState"] },
	},
	events: {
		row: row<{ value: EventBBGM; input: EventBBGMWithoutKey }>(),
		keyPath: "eid",
		autoIncrement: true,
		indexes: {
			season: { keyPath: "season" },
			pids: { keyPath: "pids", multiEntry: true },
			dpids: { keyPath: "dpids", multiEntry: true },
		},
		cache: { pkType: "number" },
		file: { sections: ["newsFeedTransactions", "newsFeedOther"] },
	},
	games: {
		row: row<{ value: Game }>(),
		keyPath: "gid",
		indexes: {
			noteBool: { keyPath: "noteBool" },
			season: { keyPath: "season" },
		},
		cache: { pkType: "number" },
		file: { sections: ["games"] },
	},
	collegeTeams: {
		row: row<{ value: CollegeTeam }>(),
		keyPath: "ctid",
		college: true,
	},
	collegeSeasons: {
		row: row<{ value: CollegeSeason }>(),
		keyPath: "season",
		college: true,
	},
	collegeWeeks: {
		row: row<{ value: CollegeWeek }>(),
		keyPath: ["season", "week"],
		college: true,
	},
	collegeRosters: {
		row: row<{ value: CollegeRoster }>(),
		keyPath: "season",
		college: true,
	},
} as const satisfies Record<string, StoreDef>;

type Defs = typeof STORE_DEFS;

export type StoreName = keyof Defs;

export type StoreDefOf<S extends StoreName> = Defs[S];

type StoreNamesWith<Field extends keyof StoreDef> = {
	[S in StoreName]: Defs[S] extends { [K in Field]: object | true } ? S : never;
}[StoreName];

export type CachedStoreName = StoreNamesWith<"cache">;

export type CollegeStoreName = StoreNamesWith<"college">;

export type FileStoreName = StoreNamesWith<"file">;

export type LabeledFileStoreName = {
	[S in FileStoreName]: Defs[S]["file"] extends { label: false } ? never : S;
}[FileStoreName];

export type LoadedStoreName = {
	[S in CachedStoreName]: Defs[S]["cache"] extends { startsEmpty: true }
		? never
		: S;
}[CachedStoreName];

export type CacheIndexName = {
	[S in CachedStoreName]: Defs[S]["cache"] extends {
		indexes: infer I extends object;
	}
		? keyof I & string
		: never;
}[CachedStoreName];

export type CacheIndexNameOf<S extends CachedStoreName> =
	Defs[S]["cache"] extends { indexes: infer I extends object }
		? keyof I & string
		: never;

type SpecField<
	S extends StoreName,
	F extends keyof RowSpec,
> = Defs[S]["row"] extends { [K in F]?: infer T } ? NonNullable<T> : never;

export type CacheIndexInfo = CacheIndexDef & { name: CacheIndexName };

export type StoreRow<S extends StoreName> = NonNullable<
	Defs[S]["row"]["value"]
>;

export type StoreRowInput<S extends StoreName> =
	"input" extends keyof Defs[S]["row"] ? SpecField<S, "input"> : StoreRow<S>;

export type StoreRowCached<S extends StoreName> =
	"cached" extends keyof Defs[S]["row"] ? SpecField<S, "cached"> : StoreRow<S>;

export type StoreKey<S extends StoreName> = "key" extends keyof Defs[S]["row"]
	? SpecField<S, "key">
	: never;

export type StoreKeyType<S extends CachedStoreName> =
	Defs[S]["cache"]["pkType"] extends "string" ? string : number;

export const STORE_NAMES: StoreName[] = keys(STORE_DEFS);

export const CACHED_STORE_NAMES = STORE_NAMES.filter(
	(store): store is CachedStoreName => "cache" in STORE_DEFS[store],
);

export const FILE_STORE_NAMES = STORE_NAMES.filter(
	(store): store is FileStoreName => "file" in STORE_DEFS[store],
);

export const COLLEGE_STORE_NAMES = STORE_NAMES.filter(
	(store): store is CollegeStoreName => "college" in STORE_DEFS[store],
);

const sectionsOf = (store: FileStoreName): readonly ExportSection[] =>
	STORE_DEFS[store].file.sections;

/** Stores a section writes to the league file, in the order they are written. */
export const storesInSection = (section: ExportSection): FileStoreName[] =>
	FILE_STORE_NAMES.filter((store) => sectionsOf(store).includes(section));

/** The in-memory indexes the cache keeps for a store, in the order the table lists them. */
export const cacheIndexesOf = (store: CachedStoreName): CacheIndexInfo[] => {
	const { cache } = STORE_DEFS[store];
	const indexes: Record<string, CacheIndexDef> =
		"indexes" in cache ? cache.indexes : {};
	// Object.entries widens the names to string, but they are the keys of the table
	return Object.entries(indexes).map(([name, index]) => ({
		...index,
		name: name as CacheIndexName,
	}));
};

/** One value per cached store, built by the same function for each. */
export const mapCachedStores = <T>(
	build: (store: CachedStoreName) => T,
): Record<CachedStoreName, T> =>
	// Object.fromEntries widens the keys to string, but they are the cached store names
	Object.fromEntries(
		CACHED_STORE_NAMES.map((store) => [store, build(store)]),
	) as Record<CachedStoreName, T>;
