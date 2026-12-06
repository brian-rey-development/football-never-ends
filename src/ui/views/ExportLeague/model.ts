import {
	gameAttributesKeysGameState,
	gameAttributesKeysTeams,
} from "../../../common/defaultGameAttributes.ts";
import {
	EXPORT_SECTIONS,
	storesInSection,
	type ExportSection,
} from "../../../common/storeDefs.ts";
import type { LogEventType } from "../../../common/types/events.ts";
import { types } from "../../../common/transactionInfo.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import type makeExportStream from "../../util/makeExportStream.ts";
import { safeLocalStorage } from "../../util/safeLocalStorage.ts";

export type ExportLeagueKey = ExportSection | "gameHighs";

export type Category = {
	name: ExportLeagueKey;
	title: string;
	desc: string;
	default: boolean;
};

export type Checked = Record<ExportLeagueKey, boolean>;

export type BulkType =
	| "default"
	| "none"
	| "all"
	| "teamsOnly"
	| "leagueSettingsOnly";

type Options = NonNullable<Parameters<typeof makeExportStream>[1]>;
type Filter = NonNullable<Options["filter"]>;
type ForEach = NonNullable<Options["forEach"]>;
type MapOf = NonNullable<Options["map"]>;

const section = (name: ExportSection, isDefault: boolean): Category => ({
	name,
	...copy.exportLeague.sections[name],
	default: isDefault,
});

export const categories: Category[] = [
	section("players", true),
	section("teamsBasic", true),
	section("teams", true),
	section("schedule", true),
	section("draftPicks", true),
	section("leagueSettings", true),
	section("gameState", true),
	section("newsFeedTransactions", true),
	section("newsFeedOther", true),
	section("headToHead", true),
	section("games", false),
];

const PARENT_OF: Partial<Record<ExportLeagueKey, ExportLeagueKey>> = {
	teams: "teamsBasic",
};

const BULK_ORDER: BulkType[] = [
	"default",
	"none",
	"all",
	"teamsOnly",
	"leagueSettingsOnly",
];

const wanted = (type: BulkType, category: Category) => {
	if (type === "default") {
		return category.default;
	}
	if (type === "teamsOnly") {
		return category.name === "teamsBasic";
	}
	if (type === "leagueSettingsOnly") {
		return category.name === "leagueSettings";
	}
	return type === "all";
};

const isTopLevel = (category: Category) => !(category.name in PARENT_OF);

export const bulkChecked = (type: BulkType): Checked => {
	const result = getDefaultChecked();
	for (const category of categories) {
		result[category.name] = wanted(type, category);
	}
	result.gameHighs = type === "all";
	return result;
};

export const currentBulk = (checked: Checked): BulkType | "custom" =>
	BULK_ORDER.find((type) =>
		categories
			.filter(isTopLevel)
			.every((category) => checked[category.name] === wanted(type, category)),
	) ?? "custom";

// Unchecking a parent unchecks what it holds, and checking a part checks the parent it belongs to
export const toggled = (checked: Checked, name: ExportLeagueKey): Checked => {
	const next = { ...checked, [name]: !checked[name] };
	const parent = PARENT_OF[name];
	if (parent !== undefined && next[name]) {
		next[parent] = true;
	}
	for (const { name: child } of categories) {
		if (PARENT_OF[child] === name && !next[name]) {
			next[child] = false;
		}
	}
	return next;
};

export const getDefaultChecked = (): Checked => {
	const init: Checked = {
		players: false,
		gameHighs: false,
		teamsBasic: false,
		teams: false,
		headToHead: false,
		schedule: false,
		draftPicks: false,
		leagueSettings: false,
		gameState: false,
		newsFeedTransactions: false,
		newsFeedOther: false,
		games: false,
	};
	for (const category of categories) {
		init[category.name] = category.default;
	}
	return init;
};

export const saveDefaults = (
	checked: Checked,
	compressed: boolean,
	gzip: boolean,
) => {
	safeLocalStorage.setItem("exportLeagueData", JSON.stringify(checked));
	safeLocalStorage.setItem(
		"exportLeagueFormat",
		JSON.stringify({ compressed, gzip }),
	);
};

export const loadChecked = () => {
	const checked = getDefaultChecked();
	const json = safeLocalStorage.getItem("exportLeagueData");
	if (json) {
		try {
			const settings = JSON.parse(json);
			for (const key of helpers.keys(checked)) {
				if (typeof settings[key] === "boolean") {
					checked[key] = settings[key];
				}
			}
		} catch {}
	}
	return checked;
};

const loadFormat = (key: "compressed" | "gzip"): boolean => {
	const json = safeLocalStorage.getItem("exportLeagueFormat");
	if (json) {
		try {
			const settings = JSON.parse(json);
			if (typeof settings[key] === "boolean") {
				return settings[key];
			}
		} catch {}
	}
	return true;
};

export const loadCompressed = () => loadFormat("compressed");

export const loadGzip = () =>
	// Safari 16.4 (can remove this and other checks for the existence of DecompressionStream and CompressionStream)
	typeof DecompressionStream === "undefined" ? false : loadFormat("gzip");

const includesSeasonInfo = (checked: Checked) =>
	checked.players ||
	checked.teams ||
	checked.headToHead ||
	checked.schedule ||
	checked.draftPicks;

const eventCategory = (event: { type: LogEventType }) =>
	types[event.type]?.category;

const isTransaction = (event: { type: LogEventType }) => {
	const category = eventCategory(event);
	return category === "transaction" || category === "draft";
};

const gameAttributesFilter =
	(checked: Checked): Filter["gameAttributes"] =>
	(row) => {
		const withSeason = includesSeasonInfo(checked);
		if (withSeason && (row.key === "season" || row.key === "startingSeason")) {
			return true;
		}
		// Short circuit if none of the other settings are enabled
		if (
			withSeason &&
			!checked.leagueSettings &&
			!checked.gameState &&
			!checked.teamsBasic
		) {
			return false;
		}
		const inState = gameAttributesKeysGameState.includes(row.key);
		const inTeams = gameAttributesKeysTeams.includes(row.key);
		// If leagueSettings is not checked, that means at least one of gameState or teamsBasic is, so filter out any other settings
		if (!checked.leagueSettings && !inState && !inTeams) {
			return false;
		}
		return (
			!(inState && !checked.gameState) && !(inTeams && !checked.teamsBasic)
		);
	};

const filterOf = (checked: Checked): Filter => {
	if (checked.newsFeedTransactions && !checked.newsFeedOther) {
		return { events: isTransaction };
	}
	if (!checked.newsFeedTransactions && checked.newsFeedOther) {
		return { events: (event) => !isTransaction(event) };
	}
	const settings =
		checked.leagueSettings ||
		checked.gameState ||
		checked.teamsBasic ||
		includesSeasonInfo(checked);
	return settings ? { gameAttributes: gameAttributesFilter(checked) } : {};
};

const withoutGameHighs =
	(stats: readonly string[]): NonNullable<ForEach["players"]> =>
	(p) => {
		for (const row of p.stats) {
			// stats.max is not known statically
			const rowRecord: Record<string, unknown> = row;
			for (const stat of stats) {
				delete rowRecord[stat];
			}
		}
	};

const basicTeam: NonNullable<MapOf["teams"]> = (t) => ({
	tid: t.tid,
	abbrev: t.abbrev,
	region: t.region,
	name: t.name,
	imgURL: t.imgURL,
	imgURLSmall: t.imgURLSmall,
	colors: t.colors,
	jersey: t.jersey,
	cid: t.cid,
	did: t.did,
	pop: t.pop,
	stadiumCapacity: t.stadiumCapacity,
	disabled: t.disabled,
	srID: t.srID,
});

export const getExportInfo = (
	maxStats: readonly string[],
	checked: Checked,
) => {
	const stores = [
		...new Set(
			EXPORT_SECTIONS.filter((key) => checked[key]).flatMap(storesInSection),
		),
	];
	const forEach: ForEach = {};
	if (checked.players && !checked.gameHighs) {
		forEach.players = withoutGameHighs(maxStats);
	}
	const map: MapOf = {};
	if (checked.teamsBasic && !checked.teams) {
		map.teams = basicTeam;
	}
	return { stores, filter: filterOf(checked), forEach, map };
};
