import { countBy, orderBy, range } from "../../../../common/utils.ts";
import { shuffle } from "../../../../common/random.ts";
import { logAsEitherIfApplicable } from "./eitherGames.ts";
import type { Attempt, FinalizeContext, OneGameRemaining } from "./state.ts";
import {
	LEVELS,
	type Level,
	type MyTeam,
	type NumGamesTargets,
} from "./types.ts";

const getDivOneGameFlags = ({
	teamsGroupedByDid,
	numGamesTargetsByDid,
}: FinalizeContext) => {
	const flags: Record<number, boolean> = {};
	for (const didString of Object.keys(teamsGroupedByDid)) {
		const did = Number.parseInt(didString);

		// If there are no teams in a div, this check is needed
		const targets = numGamesTargetsByDid[did];
		if (targets) {
			const numTeams = teamsGroupedByDid[did]!.div.length;
			flags[did] = (numTeams * targets.excess.div) % 2 === 1;
		}
	}
	return flags;
};

const getConfOneGameFlags = ({
	teams,
	settings,
	numGamesConf,
}: FinalizeContext) => {
	// 0 if null, because those teams will get lumped into "other" in groupTeamsByDid
	const numGamesConf2 = numGamesConf ?? 0;
	const numTeamsByCid = countBy(teams, (t) => t.seasonAttrs.cid);
	const flags: Record<number, boolean> = {};
	for (const cid of new Set(settings.divs.map((div) => div.cid))) {
		flags[cid] = ((numTeamsByCid[cid] ?? 0) * numGamesConf2) % 2 === 1;
	}
	return flags;
};

// Used when numGames * numTeams is odd. conf one is tricky, because we need to consider the whole conf not just the conf teams for a given div (think 3 divisions and 15 teams in a conf with 1 game, that's 7.5 needed games).
export const getAllowOneTeamWithOneGameRemainingBase = (
	context: FinalizeContext,
): OneGameRemaining => ({
	div: getDivOneGameFlags(context),
	conf: getConfOneGameFlags(context),
	other: (context.teams.length * context.settings.numGames) % 2 === 1,
});

const allowOneGameRemaining = (attempt: Attempt, t: MyTeam, level: Level) => {
	const allowed = attempt.allowOneTeamWithOneGameRemaining;
	if (level === "div") {
		return allowed.div[t.seasonAttrs.did];
	}
	if (level === "conf") {
		return allowed.conf[t.seasonAttrs.cid];
	}
	return allowed.other;
};

const applyOneGameRemaining = (attempt: Attempt, t: MyTeam, level: Level) => {
	const allowed = attempt.allowOneTeamWithOneGameRemaining;
	if (level === "div") {
		allowed.div[t.seasonAttrs.did] = false;
	} else if (level === "conf") {
		allowed.conf[t.seasonAttrs.cid] = false;
	} else {
		allowed.other = false;
	}
};

type ExcessGamesRemaining = Record<number, NumGamesTargets["excess"]>;

// Randomly find numGames games in group. Max one game per team, because if it was more than one game per team it wouldn't be an "excess" matchup
const getRandomGroupIndexes = (
	group: MyTeam[],
	excessGamesRemainingByTid: ExcessGamesRemaining,
	level: Level,
) => {
	const groupIndexes = range(group.length);
	shuffle(groupIndexes);

	// Order by team with most games remaining
	return orderBy(
		groupIndexes,
		(i) => excessGamesRemainingByTid[group[i]!.tid]![level],
		"desc",
	);
};

const skipLastGameIfAllowed = (
	attempt: Attempt,
	excessGamesRemaining: NumGamesTargets["excess"],
	t: MyTeam,
	level: Level,
) => {
	if (
		allowOneGameRemaining(attempt, t, level) &&
		excessGamesRemaining[level] === 1
	) {
		applyOneGameRemaining(attempt, t, level);
		excessGamesRemaining[level] -= 1;
		attempt.skippedGameCounts.add(t.tid);
	}
};

const pairExcessGame = (
	attempt: Attempt,
	excessByTid: ExcessGamesRemaining,
	t: MyTeam,
	t2: MyTeam,
	level: Level,
) => {
	logAsEitherIfApplicable(attempt, t.tid, t2.tid, level);
	excessByTid[t.tid]![level] -= 1;
	excessByTid[t2.tid]![level] -= 1;
};

// Pair t with teams of the group that still need an excess game, until t needs no more
const pairWithGroup = (
	attempt: Attempt,
	excessByTid: ExcessGamesRemaining,
	group: MyTeam[],
	t: MyTeam,
	level: Level,
) => {
	for (const groupIndex of getRandomGroupIndexes(group, excessByTid, level)) {
		const t2 = group[groupIndex]!;

		// Make sure other team needs a game
		if (t.tid !== t2.tid && excessByTid[t2.tid]![level] !== 0) {
			pairExcessGame(attempt, excessByTid, t, t2, level);
		}

		if (excessByTid[t.tid]![level] === 0) {
			break;
		}
	}
};

// Returns false if the matchups could not be made, so the whole attempt needs to be redone
const makeExcessMatchupsForLevel = (
	context: FinalizeContext,
	attempt: Attempt,
	excessGamesRemainingByTid: ExcessGamesRemaining,
	t: MyTeam,
	level: Level,
) => {
	const excessGamesRemaining = excessGamesRemainingByTid[t.tid]!;
	if (excessGamesRemaining[level] === 0) {
		return true;
	}

	const group = context.teamsGroupedByDid[t.seasonAttrs.did]![level];
	pairWithGroup(attempt, excessGamesRemainingByTid, group, t, level);
	skipLastGameIfAllowed(attempt, excessGamesRemaining, t, level);

	return excessGamesRemaining[level] <= 0;
};

// Track number of games left for each team in each category
const initExcessGamesRemaining = ({
	teams,
	numGamesTargetsByDid,
}: FinalizeContext) => {
	const excessGamesRemainingByTid: ExcessGamesRemaining = {};
	for (const t of teams) {
		excessGamesRemainingByTid[t.tid] = {
			...numGamesTargetsByDid[t.seasonAttrs.did]!.excess,
		};
	}
	return excessGamesRemainingByTid;
};

// Make all the excess matchups (for odd number of games between teams, someone randomly gets an extra home game). Returns false if it failed.
export const makeExcessMatchups = (ctx: FinalizeContext, attempt: Attempt) => {
	const { teams } = ctx;
	const excessGamesRemainingByTid = initExcessGamesRemaining(ctx);

	// Shuffle teams, cause particularly with confs you have the same teams available in multiple different groups, since in-division teams are already subtracted, so we don't want to fall into a rut based on team order
	const teamIndexes = range(teams.length);
	shuffle(teamIndexes);

	return teamIndexes.every((teamIndex) =>
		LEVELS.every((level) =>
			makeExcessMatchupsForLevel(
				ctx,
				attempt,
				excessGamesRemainingByTid,
				teams[teamIndex]!,
				level,
			),
		),
	);
};
