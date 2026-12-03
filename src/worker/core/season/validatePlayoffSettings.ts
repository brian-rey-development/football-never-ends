import type { ByConf } from "../../../common/types/playoffs.ts";
import { getNumPlayoffTeamsRaw } from "./getNumPlayoffTeams.ts";

type PlayoffSettings = {
	numRounds: number;
	numPlayoffByes: number;
	numActiveTeams: number | undefined; // For DefaultNewLeagueSettings where we can know everything but this
	playIn: boolean;
	byConf: ByConf;
};

type ByesInputs = Pick<
	PlayoffSettings,
	"numRounds" | "numPlayoffByes" | "byConf"
>;

const getByConfProblem = ({
	numRounds,
	numPlayoffByes,
	byConf,
}: ByesInputs) => {
	if (byConf === false || numPlayoffByes <= 0) {
		return;
	}

	// This would be handled by the below check too, but this is a nicer error message for the common case
	if (numRounds === 2) {
		return "You cannot have any byes in a two round playoff split by conference.";
	}

	// Make sure there are not too many byes
	if (numRounds > 0 && numPlayoffByes >= 2 ** (numRounds - 1)) {
		return "Too many byes for your playoff settings.";
	}
};

const getShortPlayoffProblem = ({ numRounds, numPlayoffByes }: ByesInputs) => {
	if (numPlayoffByes <= 0) {
		return;
	}
	if (numRounds === 1) {
		return "You cannot have any byes in a one round playoff.";
	}
	if (numRounds === 0) {
		return "You cannot have any byes if the playoffs are disabled.";
	}
};

const validateByes = (inputs: ByesInputs) => {
	if (inputs.numPlayoffByes < 0) {
		throw new Error("Cannot have a negative number of byes");
	}

	const problem = getByConfProblem(inputs) ?? getShortPlayoffProblem(inputs);
	if (problem) {
		throw new Error(problem);
	}
};

const validatePlayIn = ({
	numRounds,
	playIn,
	byConf,
}: Pick<PlayoffSettings, "numRounds" | "playIn" | "byConf">) => {
	if (numRounds === 1 && playIn && byConf !== false) {
		throw new Error(
			"You cannot have a play-in tournament if there is only one playoff round and the playoffs are split by conference.",
		);
	}
};

const tooManyTeamsMessage = (
	{ numRounds, numPlayoffByes, playIn }: PlayoffSettings,
	numPlayoffTeams: number,
	numActiveTeams: number,
) => {
	const playInText = playIn ? " and a play-in tournament" : "";
	return `${numRounds} playoff rounds with ${numPlayoffByes} first round byes${playInText} means ${numPlayoffTeams} teams make the playoffs, but there are only ${numActiveTeams} teams in the league`;
};

const validateEnoughTeams = (settings: PlayoffSettings) => {
	const { numActiveTeams } = settings;
	const numTeams = getNumPlayoffTeamsRaw(settings);
	const numPlayoffTeams = numTeams.numPlayoffTeams + numTeams.numPlayInTeams;

	if (numActiveTeams !== undefined && numPlayoffTeams > numActiveTeams) {
		throw new Error(
			tooManyTeamsMessage(settings, numPlayoffTeams, numActiveTeams),
		);
	}
};

const validateSecondRoundSize = ({
	numRounds,
	numPlayoffByes,
}: Pick<PlayoffSettings, "numRounds" | "numPlayoffByes">) => {
	let numTeamsSecondRound;
	if (numRounds === 1) {
		// Because there is no second round!
		numTeamsSecondRound = 0;
	} else {
		numTeamsSecondRound = 2 ** (numRounds - 1);
	}

	if (numTeamsSecondRound < numPlayoffByes) {
		throw new Error(
			`With ${numRounds} playoff rounds, you need ${numTeamsSecondRound} teams in the second round, so it's not possible to have ${numPlayoffByes} first round byes`,
		);
	}
};

const validatePlayoffSettings = (settings: PlayoffSettings) => {
	validateByes(settings);
	validatePlayIn(settings);
	validateEnoughTeams(settings);
	validateSecondRoundSize(settings);
};

export default validatePlayoffSettings;
