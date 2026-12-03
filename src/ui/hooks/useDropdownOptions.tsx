import { TEAM_STATS_TABLES } from "../../common/statsTables.ts";
import { REMAINING_PLAYOFF_TEAMS_PHASES } from "../../common/constants.ts";
import { POSITIONS } from "@fne/football";
import { useLocal } from "../util/local.ts";
import type { LocalStateUI } from "../../common/types/ui.ts";
import { orderBy } from "../../common/utils.ts";
import { makeResponsiveDropdownOption } from "../../common/makeResponsiveDropdownOption.tsx";
import { dropdownKeys } from "../../common/dropdownKeys.ts";
import {
	getFirstUpcomingFreeAgentsSeason,
	hasCurrentSeasonDraftHappened,
	isCurrentSeasonComplete,
} from "../../common/seasons.ts";
import type {
	DropdownLabel,
	DropdownOption,
	TeamsSource,
	SeasonsSource,
	DynamicDropdownSource,
	DropdownOptionsSource,
} from "../../common/dropdownTypes.ts";
import { copy, fill } from "../copy.ts";

const D = copy.dropdowns;

const responsive = ({ short, long }: { short: string; long: string }) =>
	makeResponsiveDropdownOption(short, long);

// Options that depend on the current league state, so they can't be a static list
export const dropdownOptionsStateKeys = [
	"hideDisabledTeams",
	"nextPhase",
	"phase",
	"season",
	"startingSeason",
	"teamInfoCache",
] as const;

export type DropdownOptionsState = Pick<
	LocalStateUI,
	(typeof dropdownOptionsStateKeys)[number]
>;

const getTeamOptions = (
	source: TeamsSource,
	state: DropdownOptionsState,
): DropdownOption[] => {
	const options: DropdownOption[] = [];

	if (source.all) {
		options.push({
			key: "all",
			label: responsive(D.teams.all),
		});
	}
	if (
		source.remainingPlayoffTeams &&
		REMAINING_PLAYOFF_TEAMS_PHASES.has(state.phase)
	) {
		options.push({
			key: "playoffs",
			label: responsive(D.teams.playoffs),
		});
	}
	if (source.watch) {
		options.push({
			key: "watch",
			label: responsive(D.teams.watch),
		});
	}
	if (source.yourTeams) {
		options.push({ key: "your_teams", label: D.teams.yourTeams });
	}

	const teams = state.teamInfoCache.map((t, tid) => ({ ...t, tid }));
	const sortedTeams = [
		...orderBy(
			teams.filter((t) => !t.disabled),
			["region", "name"],
		),
		...(state.hideDisabledTeams
			? []
			: orderBy(
					teams.filter((t) => t.disabled),
					["region", "name"],
				)),
	];

	for (const t of sortedTeams) {
		const withStatus = (name: string) =>
			t.disabled ? fill(D.teams.inactive, { name }) : name;
		options.push({
			key: t.tid,
			label: makeResponsiveDropdownOption(
				withStatus(t.abbrev),
				withStatus(`${t.region} ${t.name}`),
			),
			urlPart: `${t.abbrev}_${t.tid}`,
		});
	}

	return options;
};

// Keep synced with league/create.js
const NUM_PAST_SEASONS = 20;

const getSeasonOptions = (
	source: SeasonsSource,
	state: DropdownOptionsState,
): DropdownOption[] => {
	const seasons: number[] = [];
	for (let season = state.season; season >= state.startingSeason; season--) {
		seasons.push(season);
	}

	if (source.pastDrafts) {
		for (
			let season = state.startingSeason - 1;
			season >= state.startingSeason - NUM_PAST_SEASONS;
			season--
		) {
			seasons.push(season);
		}

		if (!hasCurrentSeasonDraftHappened(state)) {
			seasons.shift();
		}
	}

	if (source.completedOnly && !isCurrentSeasonComplete(state)) {
		seasons.shift();
	}

	const options: DropdownOption[] = [];

	if (source.current) {
		options.push({ key: "current", label: D.seasons.current });
	}
	if (source.career) {
		options.push({ key: "career", label: D.seasons.career });
	}
	if (source.all) {
		options.push({
			key: "all",
			label: responsive(D.seasons.all),
		});
	}

	for (const season of seasons) {
		options.push({ key: season, label: String(season) });
	}

	return options;
};

const getUpcomingSeasonOptions = (
	state: DropdownOptionsState,
): DropdownOption[] => {
	const firstSeason = getFirstUpcomingFreeAgentsSeason(state);

	const options: DropdownOption[] = [];
	for (let season = firstSeason + 4; season >= firstSeason; season--) {
		options.push({ key: season, label: String(season) });
	}

	return options;
};

export const getDropdownOptions = (
	source: DropdownOptionsSource,
	state: DropdownOptionsState,
): DropdownOption[] => {
	if (Array.isArray(source)) {
		return source;
	}

	if (source.type === "teams") {
		return getTeamOptions(source, state);
	}

	if (source.type === "seasons") {
		return getSeasonOptions(source, state);
	}

	return getUpcomingSeasonOptions(state);
};

// Compares as strings, like <select> does, so a value read from a <select> matches a numeric key
export const findDropdownOption = (
	options: DropdownOption[],
	value: number | string,
) => {
	return options.find((option) => String(option.key) === String(value));
};

// Value that goes in the URL for the option with key value, or value itself if it's not one of the options (like a disabled team that is hidden from the dropdown, which the worker can still look up by tid)
export const getDropdownUrlPart = (
	options: DropdownOption[],
	value: number | string,
) => {
	const option = findDropdownOption(options, value);
	if (option) {
		return option.urlPart ?? option.key;
	}

	return value;
};

const useDropdownOptions = (source: DynamicDropdownSource) => {
	const state = useLocal([...dropdownOptionsStateKeys]);
	return getDropdownOptions(source, state);
};

export default useDropdownOptions;

// For the shared dropdown keys, so the UI shows the same options that the worker accepts
const makeOptions = (
	keys: readonly string[],
	labels: Record<string, DropdownLabel | undefined>,
): DropdownOption[] => {
	return keys.map((key) => {
		const label = labels[key];
		if (label === undefined) {
			throw new Error(`Missing dropdown label for "${key}"`);
		}
		return { key, label };
	});
};

const playoffsLabels = {
	regularSeason: responsive(D.playoffs.regularSeason),
	playoffs: D.playoffs.playoffs,
	combined: D.playoffs.combined,
};

const statTypeLabels: Record<string, DropdownLabel | undefined> = {
	perGame: responsive(D.statTypes.perGame),
	totals: D.statTypes.totals,
	passing: D.statTypes.passing,
	rushingReceiving: D.statTypes.rushingReceiving,
	blocking: D.statTypes.blocking,
	defense: D.statTypes.defense,
	kicking: D.statTypes.kicking,
	punting: D.statTypes.punting,
	returns: D.statTypes.returns,
	advancedPassing: D.statTypes.advancedPassing,
	advancedRushingReceiving: D.statTypes.advancedRushingReceiving,
	advancedCoverage: D.statTypes.advancedCoverage,
	advanced: D.statTypes.advanced,
	gameHighs: D.statTypes.gameHighs,
};

const teamStatsLabelOverrides: Record<string, DropdownLabel> = {
	opponent: responsive(D.teamStats.opponent),
};

// Team stats tables with the same key as a player stats type (like "returns") get the same label, so the player and team stats dropdowns match
const teamStatsLabels = Object.fromEntries(
	Object.entries(TEAM_STATS_TABLES).map(([key, table]) => [
		key,
		teamStatsLabelOverrides[key] ?? statTypeLabels[key] ?? table.name,
	]),
);

// Static option lists, for dropdowns whose options don't depend on league state
export const dropdownOptions = {
	depth: POSITIONS.map((pos: string) => ({
		key: pos,
		label: pos,
	})) as DropdownOption[],
	eventType: [
		{ key: "all", label: responsive(D.eventType.all) },
		{ key: "draft", label: D.eventType.draft },
		{ key: "freeAgent", label: D.eventType.freeAgent },
		{ key: "reSigned", label: D.eventType.reSigned },
		{ key: "release", label: D.eventType.release },
		{ key: "trade", label: D.eventType.trade },
	],
	newestOldestFirst: [
		{ key: "newest", label: D.newestOldestFirst.newest },
		{ key: "oldest", label: D.newestOldestFirst.oldest },
	],
	newsLevels: [
		{ key: "big", label: D.newsLevels.big },
		{ key: "normal", label: D.newsLevels.normal },
		{ key: "all", label: responsive(D.newsLevels.all) },
	],
	notesType: [
		{ key: "draftPick", label: D.notesType.draftPick },
		{ key: "game", label: D.notesType.game },
		{ key: "player", label: D.notesType.player },
		{ key: "teamSeason", label: D.notesType.teamSeason },
	],
	playerProfile: [
		{ key: "overview", label: D.playerProfile.overview },
		{ key: "gameLog", label: D.playerProfile.gameLog },
	],
	playoffs: makeOptions(dropdownKeys.playoffs, playoffsLabels),
	playoffsCombined: makeOptions(dropdownKeys.playoffsCombined, playoffsLabels),
	shows: makeOptions(dropdownKeys.shows, {
		10: D.shows.past10,
		all: responsive(D.seasons.all),
	}),
	standingsType: [
		{ key: "league", label: responsive(D.standingsType.league) },
		{ key: "conf", label: responsive(D.standingsType.conf) },
		{ key: "div", label: responsive(D.standingsType.div) },
	],
	statTypesAdv: makeOptions(dropdownKeys.statTypesAdv, statTypeLabels),
	statTypesDists: makeOptions(dropdownKeys.statTypesDists, statTypeLabels),
	statTypesStrict: makeOptions(dropdownKeys.statTypesStrict, statTypeLabels),
	teamAdvanced: makeOptions(dropdownKeys.teamAdvanced, teamStatsLabels),
	teamOpponentAdvanced: makeOptions(
		dropdownKeys.teamOpponentAdvanced,
		teamStatsLabels,
	),
	teamRecordsFilter: [
		{ key: "all", label: responsive(D.teams.all) },
		{ key: "your_teams", label: D.teams.yourTeams },
	],
	teamRecordType: [
		{ key: "by_team", label: D.teamRecordType.byTeam },
		{
			key: "by_conf",
			label: responsive(D.teamRecordType.byConf),
		},
		{
			key: "by_div",
			label: responsive(D.teamRecordType.byDiv),
		},
	],
	typeFreeAgents: [
		{ key: "available", label: D.typeFreeAgents.available },
		{ key: "signed", label: D.typeFreeAgents.signed },
		{ key: "both", label: D.typeFreeAgents.both },
	],
} satisfies Record<string, DropdownOption[]>;
