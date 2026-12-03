import helpers from "../../../util/helpers.ts";
import { groupByUnique } from "../../../../common/utils.ts";
import {
	makeExcessMatchups,
	getAllowOneTeamWithOneGameRemainingBase,
} from "./excessMatchups.ts";
import { tryAssignEitherGames } from "./homeAway.ts";
import { pairSkippedGames, skipMissingGames } from "./skippedGames.ts";
import { SkippedGameCounts } from "./state.ts";
import type {
	Attempt,
	FinalizeContext,
	OneGameRemaining,
	RequiredMatchupsState,
} from "./state.ts";
import { getNumGames } from "./targets.ts";

const MAX_EXCESS_ATTEMPTS = 1000;
const MAX_HOME_AWAY_ATTEMPTS = 1000;

export type FinalizeParams = Pick<
	FinalizeContext,
	"numGamesTargetsByDid" | "settings" | "teams" | "teamsGroupedByDid"
> & { ignoreNumGamesDivConf: boolean };

const makeFinalizeContext = ({
	ignoreNumGamesDivConf,
	...rest
}: FinalizeParams): FinalizeContext => {
	const { numGamesDiv, numGamesConf } = getNumGames(
		rest.settings,
		ignoreNumGamesDivConf,
	);
	const teamsByTid = groupByUnique(rest.teams, "tid");
	return { ...rest, teamsByTid, numGamesDiv, numGamesConf };
};

// State that gets thrown away and rebuilt every time matchups fail to be made
const newAttempt = (
	required: RequiredMatchupsState,
	allowOneTeamWithOneGameRemaining: OneGameRemaining,
): Attempt => ({
	tidsEither: required.tidsEither.clone(),
	scheduleCounts: helpers.deepCopy(required.scheduleCounts),
	allowOneTeamWithOneGameRemaining: helpers.deepCopy(
		allowOneTeamWithOneGameRemaining,
	),
	tidsDoneTwoExcess: [],
	skippedGameCounts: new SkippedGameCounts(),
});

const assignHomeAway = (context: FinalizeContext, attempt: Attempt) => {
	for (let tries = 1; tries <= MAX_HOME_AWAY_ATTEMPTS; tries++) {
		const tidsDone = tryAssignEitherGames(context, attempt);
		if (tidsDone) {
			return { tidsDone, tries };
		}
	}
	return { tidsDone: undefined, tries: MAX_HOME_AWAY_ATTEMPTS };
};

const tryAttempt = (context: FinalizeContext, attempt: Attempt) => {
	if (!makeExcessMatchups(context, attempt)) {
		// Failed to make matchups, try again
		return { tidsDone: undefined, tries: 0 };
	}

	skipMissingGames(context, attempt);
	pairSkippedGames(context, attempt);
	return assignHomeAway(context, attempt);
};

const getFailureMessage = (homeAwayAttempts: number) =>
	homeAwayAttempts === 0
		? "Failed to find valid matchups between teams."
		: "Failed to find valid home/away assignments.";

// Returns an error message when no valid schedule is found
export const finalize = (
	params: FinalizeParams,
	required: RequiredMatchupsState,
) => {
	let homeAwayAttempts = 0;
	const context = makeFinalizeContext(params);
	const allowOneBase = getAllowOneTeamWithOneGameRemainingBase(context);

	for (let attempts = 0; attempts < MAX_EXCESS_ATTEMPTS; attempts++) {
		const attempt = newAttempt(required, allowOneBase);
		const result = tryAttempt(context, attempt);
		homeAwayAttempts += result.tries;
		if (result.tidsDone) {
			return [...attempt.tidsDoneTwoExcess, ...result.tidsDone];
		}
	}

	return getFailureMessage(homeAwayAttempts);
};
