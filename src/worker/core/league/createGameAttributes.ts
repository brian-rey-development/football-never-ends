import { PHASE } from "../../../common/constants.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type {
	GameAttributesLeagueWithHistory,
	GameAttributeWithHistory,
} from "../../../common/types/gameAttributes.ts";
import logEvent from "../../util/logEvent.ts";
import { wrapNewValueIfCurrentlyWrapped } from "../../util/g.ts";
import getInitialNumGamesConfDivSettings from "../season/getInitialNumGamesConfDivSettings.ts";
import { getPlayoffsByConfFromSettings } from "../season/getPlayoffsByConf.ts";
import type { TeamInfo } from "./createStream/types.ts";
import getValidNumGamesPlayoffSeries from "./getValidNumGamesPlayoffSeries.ts";
import { actualPhase } from "../../util/actualPhase.ts";
import { gameAttributeHasHistory } from "../../../common/gameAttributeHasHistory.ts";
import { unwrapGameAttribute } from "../../../common/unwrapGameAttribute.ts";
import {
	defaultGameAttributes,
	wrapFromStart,
} from "../../../common/defaultGameAttributes.ts";
import { last } from "@fne/kernel";
import { generateScoutingSeed } from "../scouting/seed.ts";
import { getTeamInfoCache } from "../team/getTeamInfoCache.ts";
import validatePlayoffSettings from "../season/validatePlayoffSettings.ts";

type GameAttributes = GameAttributesLeagueWithHistory;
type GameAttributesInput = Partial<GameAttributesLeagueWithHistory>;

const GRACE_PERIOD_SEASONS = 2;
const GRACE_PERIOD_SEASONS_AFTER_REGULAR_SEASON = 3;
const MAX_PLAYOFF_TEAM_FRACTION = 0.75;

// Hack to replace null with -Infinity, cause Infinity is not in JSON spec. The first entry could be null/undefined, which could happen for riggedLottery and maybe others
const replaceNullStartWithNegativeInfinity = (value: unknown) => {
	if (!Array.isArray(value) || value.length === 0) {
		return;
	}
	const first: unknown = value[0];
	if (
		typeof first === "object" &&
		first !== null &&
		"start" in first &&
		first.start === null
	) {
		first.start = -Infinity;
	}
};

const applyInputAttributes = (
	gameAttributes: GameAttributes,
	gameAttributesInput: GameAttributesInput,
) => {
	for (const [key, value] of Object.entries(gameAttributesInput)) {
		// userTid is handled special below
		if (key !== "userTid") {
			Object.assign(gameAttributes, { [key]: value });
		}

		replaceNullStartWithNegativeInfinity(value);
	}
};

// Keep in sync with g.wrap
const getCurrentSeasonForWrap = (gameAttributes: GameAttributes) => {
	const currentSeason = gameAttributes.season;
	if (
		actualPhase(gameAttributes.phase, gameAttributes.nextPhase) > PHASE.PLAYOFFS
	) {
		return currentSeason + 1;
	}
	return currentSeason;
};

const setUserTidForSeason = (
	gameAttributes: GameAttributes,
	history: GameAttributeWithHistory<number>,
	userTid: number,
) => {
	const currentSeason = getCurrentSeasonForWrap(gameAttributes);
	const lastValue = last(history);
	if (lastValue.start === currentSeason) {
		// Overwrite entry for this season
		lastValue.value = userTid;
	} else {
		// Add new entry
		history.push({ start: currentSeason, value: userTid });
	}
};

// Handle league file with userTid history, but user selected a new team maybe
const applyUserTidHistory = (
	gameAttributes: GameAttributes,
	value: GameAttributesInput["userTid"],
	userTid: number,
) => {
	if (value === undefined || !gameAttributeHasHistory(value)) {
		return;
	}
	if (last(value).value === userTid) {
		// Bring over history
		gameAttributes.userTid = value;
	} else if (gameAttributes.season === gameAttributes.startingSeason) {
		// If this is first year in the file, put at -Infinity
		gameAttributes.userTid = wrapFromStart(userTid);
	} else {
		// Bring over history
		gameAttributes.userTid = value;
		setUserTidForSeason(gameAttributes, value, userTid);
	}
};

const applyInputGameAttributes = (
	gameAttributes: GameAttributes,
	gameAttributesInput: GameAttributesInput,
	userTid: number,
) => {
	applyInputAttributes(gameAttributes, gameAttributesInput);

	// 2nd pass, so we know phase/season from league file were applied already
	applyUserTidHistory(gameAttributes, gameAttributesInput.userTid, userTid);

	// Special case for userTids - don't use saved value if userTid is not in it
	if (!gameAttributes.userTids.includes(userTid)) {
		gameAttributes.userTids = [userTid];
	}
};

// Can't get fired for the first two seasons
const applyGracePeriod = (
	gameAttributes: GameAttributes,
	gameAttributesInput: GameAttributesInput,
) => {
	if (gameAttributesInput?.gracePeriodEnd !== undefined) {
		return;
	}
	const inputPhase = gameAttributesInput.nextPhase ?? gameAttributesInput.phase;
	gameAttributes.gracePeriodEnd =
		gameAttributes.season +
		(inputPhase !== undefined && inputPhase >= PHASE.PLAYOFFS
			? GRACE_PERIOD_SEASONS_AFTER_REGULAR_SEASON
			: GRACE_PERIOD_SEASONS);
};

// Extra check for lowestDifficulty, so that it won't be overwritten by a league file if the user selects Easy
// when creating a new league.
const applyLowestDifficulty = (
	gameAttributes: GameAttributes,
	gameAttributesInput: GameAttributesInput,
) => {
	const { difficulty } = gameAttributes;
	const inputLowest = gameAttributesInput?.lowestDifficulty;
	gameAttributes.lowestDifficulty = Math.min(
		difficulty,
		inputLowest === undefined ? difficulty : gameAttributes.lowestDifficulty,
	);
};

const validatePlayoffSettingsForAttributes = (
	gameAttributes: GameAttributes,
	numRounds: number,
) => {
	const byConf = getPlayoffsByConfFromSettings({
		playoffsByConf: gameAttributes.playoffsByConf,
		confs: unwrapGameAttribute(gameAttributes, "confs"),
	});

	validatePlayoffSettings({
		numRounds,
		numPlayoffByes: unwrapGameAttribute(gameAttributes, "numPlayoffByes"),
		numActiveTeams: gameAttributes.numActiveTeams,
		playIn: gameAttributes.playIn,
		byConf,
	});
};

const hasInvalidPlayoffs = (
	gameAttributes: GameAttributes,
	numRounds: number,
) => {
	try {
		validatePlayoffSettingsForAttributes(gameAttributes, numRounds);
		return false;
	} catch {
		return true;
	}
};

// Don't have too many playoff teams in custom leagues... like in a 16 team league, we don't want 16 teams in the playoffs
const trimPlayoffRounds = (numGames: number[], numTeams: number) => {
	while (
		2 ** numGames.length > MAX_PLAYOFF_TEAM_FRACTION * numTeams &&
		numGames.length > 1
	) {
		numGames.shift();
	}
};

// Ensure numGamesPlayoffSeries doesn't have an invalid value, relative to numTeams
const getValidatedNumGamesPlayoffSeries = (
	gameAttributes: GameAttributes,
	gameAttributesInput: GameAttributesInput,
	oldNumGames: number[],
) => {
	const newNumGames = hasInvalidPlayoffs(gameAttributes, oldNumGames.length)
		? getValidNumGamesPlayoffSeries(
				oldNumGames,
				undefined,
				gameAttributes.numActiveTeams,
			)
		: oldNumGames;

	if (!gameAttributesInput?.numGamesPlayoffSeries) {
		trimPlayoffRounds(newNumGames, gameAttributes.numTeams);
	}

	return newNumGames;
};

const wrapNumPlayoffByes = (gameAttributes: GameAttributes) => {
	const maybeWrapped = wrapNewValueIfCurrentlyWrapped(
		gameAttributes,
		"numPlayoffByes",
		0,
	);
	return gameAttributeHasHistory(maybeWrapped)
		? maybeWrapped
		: wrapFromStart(maybeWrapped);
};

const wrapNumGamesPlayoffSeries = (
	gameAttributes: GameAttributes,
	numGames: number[],
) => {
	const maybeWrapped = wrapNewValueIfCurrentlyWrapped(
		gameAttributes,
		"numGamesPlayoffSeries",
		numGames,
	);
	return gameAttributeHasHistory(maybeWrapped)
		? maybeWrapped
		: wrapFromStart(maybeWrapped);
};

// If we're using some non-default value of numGamesPlayoffSeries, set byes to 0 otherwise it might break for football where the default number of byes is 4
const applyNonDefaultNumGamesPlayoffSeries = (
	gameAttributes: GameAttributes,
	oldNumGames: number[],
	newNumGames: number[],
) => {
	if (JSON.stringify(oldNumGames) === JSON.stringify(newNumGames)) {
		return;
	}

	gameAttributes.numPlayoffByes = wrapNumPlayoffByes(gameAttributes);
	gameAttributes.numGamesPlayoffSeries = wrapNumGamesPlayoffSeries(
		gameAttributes,
		newNumGames,
	);
};

// If cannot handle the play-in tournament, disable
const disablePlayInIfUnsupported = (gameAttributes: GameAttributes) => {
	if (!gameAttributes.playIn) {
		return;
	}

	try {
		validatePlayoffSettingsForAttributes(
			gameAttributes,
			unwrapGameAttribute(gameAttributes, "numGamesPlayoffSeries").length,
		);
	} catch {
		gameAttributes.playIn = false;
	}
};

const NUM_GAMES_RESET_TEXT = `"# Division Games" and "# Conference Games" settings were reset because the supplied values did not work.`;

const warnNumGamesReset = (conditions: Conditions | undefined) =>
	logEvent(
		{ type: "info", text: NUM_GAMES_RESET_TEXT, saveToDb: false },
		conditions,
	);

const isNumGamesNonDefault = (gameAttributesInput: GameAttributesInput) =>
	gameAttributesInput?.numGamesConf !== defaultGameAttributes.numGamesConf ||
	gameAttributesInput?.numGamesDiv !== defaultGameAttributes.numGamesDiv;

const numGamesSettings = (gameAttributes: GameAttributes) => ({
	divs: unwrapGameAttribute(gameAttributes, "divs"),
	numGames: unwrapGameAttribute(gameAttributes, "numGames"),
	numGamesConf: gameAttributes.numGamesConf,
	numGamesDiv: gameAttributes.numGamesDiv,
});

const applyNumGamesConfDiv = (
	gameAttributes: GameAttributes,
	gameAttributesInput: GameAttributesInput,
	teamInfos: TeamInfo[],
	conditions: Conditions | undefined,
) => {
	const info = getInitialNumGamesConfDivSettings(
		teamInfos,
		numGamesSettings(gameAttributes),
	);

	gameAttributes.numGamesDiv = info.numGamesDiv;
	gameAttributes.numGamesConf = info.numGamesConf;

	// Only show warning about changed numGamesDiv and numGamesConf if the initial settings were not default
	if (info.altered && isNumGamesNonDefault(gameAttributesInput)) {
		warnNumGamesReset(conditions);
	}
};

const buildBaseGameAttributes = ({
	startingSeason,
	teamInfos,
	userTid,
}: CreateGameAttributesParams): GameAttributes => ({
	...defaultGameAttributes,
	userTid: wrapFromStart(userTid),
	userTids: [userTid],
	season: startingSeason,
	startingSeason,
	teamInfoCache: getTeamInfoCache(teamInfos),
	numTeams: teamInfos.length,
	numActiveTeams: teamInfos.filter((t) => !t.disabled).length,
});

const applyPlayoffSettings = (
	gameAttributes: GameAttributes,
	gameAttributesInput: GameAttributesInput,
) => {
	const old = unwrapGameAttribute(gameAttributes, "numGamesPlayoffSeries");
	const input = gameAttributesInput;
	const updated = getValidatedNumGamesPlayoffSeries(gameAttributes, input, old);
	applyNonDefaultNumGamesPlayoffSeries(gameAttributes, old, updated);
	disablePlayInIfUnsupported(gameAttributes);
};

type CreateGameAttributesParams = {
	gameAttributesInput: Partial<GameAttributesLeagueWithHistory>;
	startingSeason: number;
	teamInfos: TeamInfo[];
	userTid: number;
};

const applyInputAndDerived = (
	gameAttributes: GameAttributes,
	params: CreateGameAttributesParams,
) => {
	const { gameAttributesInput, userTid } = params;
	if (gameAttributesInput) {
		applyInputGameAttributes(gameAttributes, gameAttributesInput, userTid);
	}

	if (!gameAttributes.scoutingSeed) {
		gameAttributes.scoutingSeed = generateScoutingSeed();
	}

	applyGracePeriod(gameAttributes, gameAttributesInput);
	applyLowestDifficulty(gameAttributes, gameAttributesInput);
	applyPlayoffSettings(gameAttributes, gameAttributesInput);
};

const createGameAttributes = (
	params: CreateGameAttributesParams,
	conditions?: Conditions,
) => {
	const gameAttributes = buildBaseGameAttributes(params);
	applyInputAndDerived(gameAttributes, params);

	if (gameAttributes.numDraftRounds < 0) {
		throw new Error("numDraftRounds must be a positive number");
	}

	const input = params.gameAttributesInput;
	applyNumGamesConfDiv(gameAttributes, input, params.teamInfos, conditions);
	return gameAttributes;
};

export default createGameAttributes;
