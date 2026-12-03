import type { RealTeamInfo } from "../../../../common/schemas.ts";
import connectLeague from "../../../db/connectLeague.ts";
import helpers from "../../../util/helpers.ts";
import local from "../../../util/local.ts";
import lock from "../../../util/lock.ts";
import * as sim from "../../../util/sim.ts";
import g from "../../../util/g.ts";
import { getTeamInfoCache } from "../../team/getTeamInfoCache.ts";
import getRealTeamPlayerData from "../create/getRealTeamPlayerData.ts";
import {
	equalizeRegions,
	finalizeGameAttributes,
	finalizeStartingSeason,
	type GameAttributeOverrides,
} from "./gameAttributes.ts";
import { addLeagueMeta } from "./leagueMeta.ts";
import { confirmSequential, processTeamInfos } from "./teams.ts";
import type { CreateStreamProps, TeamInfo } from "./types.ts";

type BeforeProps = Pick<
	CreateStreamProps,
	| "conditions"
	| "confs"
	| "divs"
	| "fromFile"
	| "keptKeys"
	| "lid"
	| "name"
	| "settings"
	| "startingSeasonFromInput"
	| "teamsFromInput"
	| "tid"
>;

const LOGO_KEYS = ["imgURL", "imgURLSmall"] as const;

const stripLogoBbcode = (teamInfos: TeamInfo[]) => {
	for (const t of teamInfos) {
		for (const key of LOGO_KEYS) {
			const url = t[key];
			if (typeof url === "string") {
				t[key] = helpers.stripBbcode(url);
			}
		}
	}
};

// The league file only counts when its teams and game attributes are kept
const keptFromFile = ({
	fromFile,
	keptKeys,
}: Pick<BeforeProps, "fromFile" | "keptKeys">) => ({
	teams: fromFile.teams && keptKeys.has("teams") ? fromFile.teams : undefined,
	gameAttributes:
		fromFile.gameAttributes && keptKeys.has("gameAttributes")
			? fromFile.gameAttributes
			: undefined,
});

const prepareTeamInfos = (teams: TeamInfo[]) => {
	const teamInfos = helpers.addPopRank(teams);
	stripLogoBbcode(teamInfos);
	confirmSequential(teamInfos, "tid", "team");
	return teamInfos;
};

// These wouldn't be needed here, except the beforeView logic is fucked up
const resetRuntimeState = () => {
	sim.reset();
	lock.reset();
	local.reset();
};

type Kept = ReturnType<typeof keptFromFile>;

// Single out all the weird settings that don't go directly into gameAttributes
const overridesFrom = ({
	confs,
	divs,
	settings,
}: Pick<
	BeforeProps,
	"confs" | "divs" | "settings"
>): GameAttributeOverrides => {
	const { noStartingInjuries, randomization, repeatSeason, ...otherSettings } =
		settings;
	return { ...otherSettings, confs, divs };
};

type Built = ReturnType<typeof buildGameAttributes>;

const startingSeasonOf = ({
	fromFile,
	startingSeasonFromInput,
}: Pick<BeforeProps, "fromFile" | "startingSeasonFromInput">) =>
	finalizeStartingSeason(fromFile.startingSeason, startingSeasonFromInput);

const buildGameAttributes = (props: BeforeProps, kept: Kept) => {
	const teamInfos = prepareTeamInfos(kept.teams ?? props.teamsFromInput);
	const gameAttributes = finalizeGameAttributes({
		conditions: props.conditions,
		// Use fromFile.gameAttributes in addition to gameAttributeOverrides because it preserves history and any non-standard settings
		gameAttributes: kept.gameAttributes ?? {},
		gameAttributeOverrides: overridesFrom(props),
		startingSeason: startingSeasonOf(props),
		teamsCameFromFile: !!kept.teams,
		teamInfos,
		tid: props.tid,
	});

	const equalized = gameAttributes.equalizeRegions
		? equalizeRegions(teamInfos)
		: { teamInfos, averagePopulation: undefined };
	return { gameAttributes, ...equalized };
};

// Hacky - put gameAttributes in g so they can be seen by functions called from this function
const putInG = (gameAttributes: Built["gameAttributes"], lid: number) => {
	helpers.resetG();
	gameAttributes.lid = lid;
	Object.assign(g, gameAttributes);
};

const loadRealData = (
	{ conditions, keptKeys }: BeforeProps,
	kept: Kept,
	teamInfos: TeamInfo[],
) =>
	getRealTeamPlayerData(
		{
			fileHasPlayers:
				keptKeys.has("players") || teamInfos.some((t) => t.usePlayers),
			fileHasTeams: !!kept.teams,
		},
		conditions,
	);

const createTeamRows = (
	{ lid }: BeforeProps,
	{ gameAttributes, teamInfos }: Built,
	realTeamInfo: RealTeamInfo | undefined,
) => {
	putInG(gameAttributes, lid);

	// Needs to be done after g is set
	const rows = processTeamInfos({
		gameAttributes,
		realTeamInfo,
		teamInfos,
	});

	// Update after applying real team info and any other changes in processTeamInfos
	gameAttributes.teamInfoCache = getTeamInfoCache(rows.teams);
	return rows;
};

/** Everything that has to be known before the first row of the league file is written, which is the teams, the game attributes and the new league's database. */
export const beforeDBStream = async (props: BeforeProps) => {
	const { lid, name, settings, tid } = props;
	resetRuntimeState();
	const kept = keptFromFile(props);
	const built = buildGameAttributes(props, kept);
	const real = await loadRealData(props, kept, built.teamInfos);
	const rows = createTeamRows(props, built, real.realTeamInfo);
	await addLeagueMeta({ lid, name, teams: rows.teams, tid });
	return {
		...built,
		...rows,
		...real,
		activeTids: rows.teams.filter((t) => !t.disabled).map((t) => t.tid),
		// Not assigned to idb.league yet, because another league might still be open. See afterDBStream where this league becomes the current league.
		db: await connectLeague(lid),
		noStartingInjuries: settings.noStartingInjuries,
		repeatSeason: settings.repeatSeason,
	};
};
