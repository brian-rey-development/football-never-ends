import { TEAM_STATS_TABLES } from "../../common/statsTables.ts";
import { makeResponsiveDropdownOption } from "../../common/makeResponsiveDropdownOption.tsx";
import { dropdownKeys } from "../../common/dropdownKeys.ts";
import { orderBy } from "../../common/utils.ts";
import type {
	DropdownLabel,
	DropdownOption,
} from "../../common/dropdownTypes.ts";
import { useLocal } from "./local.ts";
import { copy, fill } from "../copy.ts";

const D = copy.dropdowns;

const responsive = ({ short, long }: { short: string; long: string }) =>
	makeResponsiveDropdownOption(short, long);

// Every season of the league, newest first, for a season picker inside a form
export const useSeasonOptions = (): DropdownOption[] => {
	const { season, startingSeason } = useLocal(["season", "startingSeason"]);
	return Array.from({ length: season - startingSeason + 1 }, (_, i) => ({
		key: season - i,
		label: String(season - i),
	}));
};

// All teams, then the active teams by name and the inactive ones after them unless the league hides them
export const useTeamOptions = (): DropdownOption[] => {
	const { hideDisabledTeams, teamInfoCache } = useLocal([
		"hideDisabledTeams",
		"teamInfoCache",
	]);
	const teams = teamInfoCache.map((t, tid) => ({ ...t, tid }));
	const shown = [
		...orderBy(
			teams.filter((t) => !t.disabled),
			["region", "name"],
		),
		...(hideDisabledTeams
			? []
			: orderBy(
					teams.filter((t) => t.disabled),
					["region", "name"],
				)),
	];
	const named = (t: (typeof teams)[number], name: string) =>
		t.disabled ? fill(D.teams.inactive, { name }) : name;
	return [
		{ key: "all", label: responsive(D.teams.all) },
		...shown.map((t) => ({
			key: t.tid,
			label: responsive({
				short: named(t, t.abbrev),
				long: named(t, `${t.region} ${t.name}`),
			}),
		})),
	];
};

// The options the worker accepts for each shared key, so a picker shows what the worker can serve
const makeOptions = (
	keys: readonly string[],
	labels: Record<string, DropdownLabel | undefined>,
): DropdownOption[] =>
	keys.map((key) => {
		const label = labels[key];
		if (label === undefined) {
			throw new Error(`Missing dropdown label for "${key}"`);
		}
		return { key, label };
	});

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

// Team stats tables with the same key as a player stats type (like "returns") get the same label, so the player and team pickers match
const teamStatsLabels = Object.fromEntries(
	Object.entries(TEAM_STATS_TABLES).map(([key, table]) => [
		key,
		key === "opponent"
			? responsive(D.teamStats.opponent)
			: (statTypeLabels[key] ?? table.name),
	]),
);

export const pickOptions = {
	playoffs: makeOptions(dropdownKeys.playoffs, playoffsLabels),
	playoffsCombined: makeOptions(dropdownKeys.playoffsCombined, playoffsLabels),
	statTypesAdv: makeOptions(dropdownKeys.statTypesAdv, statTypeLabels),
	teamOpponentAdvanced: makeOptions(
		dropdownKeys.teamOpponentAdvanced,
		teamStatsLabels,
	),
} satisfies Record<string, DropdownOption[]>;
