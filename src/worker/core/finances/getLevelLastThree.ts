import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { Team, TeamSeasonWithoutKey } from "../../../common/types/team.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { PHASE } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import { assertDefined } from "../../../common/utils.ts";

const NUM_SEASONS = 3;

type ExpenseKey = keyof TeamSeasonWithoutKey["expenseLevels"];
type LevelExtra =
	| {
			t: Team;
			teamSeasons: TeamSeasonWithoutKey[];
	  }
	| {
			tid: number;
			t?: Team;
			teamSeasons?: TeamSeasonWithoutKey[];
	  };

const fetchTeamSeasons = (tid: number) =>
	idb.cache.teamSeasons.indexGetAll("teamSeasonsByTidSeason", [
		[tid, g.get("season") - 2],
		[tid, g.get("season")],
	]);

// The type guarantees tid is present whenever teamSeasons or t is missing
const tidOf = (extra: LevelExtra) => (extra as { tid: number }).tid;

type LevelContribution = {
	numSeasonsToImpute: number;
	levelSum: number;
	gpSum: number;
};

const contributionOf = (
	row: TeamSeasonWithoutKey,
	t: Team,
	key: ExpenseKey,
): LevelContribution => {
	const gp = helpers.getTeamSeasonGp(row);
	const none = { numSeasonsToImpute: 0, levelSum: 0, gpSum: 0 };
	if (row.expenseLevels[key] !== 0) {
		// Normal case
		return { ...none, levelSum: row.expenseLevels[key], gpSum: gp };
	}
	if (gp !== 0) {
		// Could be dummy row, like in real players league with history. Could be a row from the current season when starting a real players league after the regular season. We have GP but no expenses, so impute expenses only.
		return { ...none, levelSum: t.initialBudget[key] * gp, gpSum: gp };
	}
	// If there are no GP and no expenses, treat as if there is no row at all, unless it's still the preseason or regular season of the current year. Otherwise, this is probably a season that hadn't started yet, so 0 expense and 0 GP is normal
	const isCurrentSeasonStarted =
		g.get("season") === row.season && g.get("phase") > PHASE.REGULAR_SEASON;
	return { ...none, numSeasonsToImpute: isCurrentSeasonStarted ? 1 : 0 };
};

const sumRecentLevels = (
	rows: TeamSeasonWithoutKey[],
	t: Team,
	key: ExpenseKey,
) => {
	let numSeasonsToImpute = 0;
	let levelSum = 0;
	let gpSum = 0;
	for (const row of rows) {
		const c = contributionOf(row, t, key);
		numSeasonsToImpute += c.numSeasonsToImpute;
		levelSum += c.levelSum;
		gpSum += c.gpSum;
	}

	return { numSeasonsToImpute, levelSum, gpSum };
};

const averageLevel = (
	teamSeasons: TeamSeasonWithoutKey[],
	t: Team,
	key: ExpenseKey,
) => {
	// Ideally up to 3 seasons would be passed to this form, but in case there's more, this handles it
	const upToLastThreeTeamSeasons = teamSeasons.slice(-NUM_SEASONS);

	const sums = sumRecentLevels(upToLastThreeTeamSeasons, t, key);
	let { numSeasonsToImpute, levelSum, gpSum } = sums;

	// In addition to the blank seasons found above, impute when there are not enough rows passed
	numSeasonsToImpute += NUM_SEASONS - upToLastThreeTeamSeasons.length;

	const numGames = g.get("numGames");

	if (numSeasonsToImpute > 0) {
		levelSum += t.initialBudget[key] * numSeasonsToImpute * numGames;
		gpSum += numSeasonsToImpute * numGames;
	}

	return gpSum > 0 ? Math.round(levelSum / gpSum) : DEFAULT_LEVEL;
};

const getLevelLastThree = async (
	key: ExpenseKey,

	// We either need to be provided t and teamSeasons, or we need the tid to fetch whatever is missing
	extra: LevelExtra,
) => {
	if (!g.get("budget")) {
		return DEFAULT_LEVEL;
	}

	const teamSeasons =
		extra.teamSeasons ?? (await fetchTeamSeasons(tidOf(extra)));
	const t = extra.t ?? (await idb.cache.teams.get(tidOf(extra)));
	assertDefined(t);

	return averageLevel(teamSeasons, t, key);
};

export default getLevelLastThree;
