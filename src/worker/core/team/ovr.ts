import playThroughInjuriesFactor from "../../../common/playThroughInjuriesFactor.ts";
import type { PrimaryPosition, PlayerInjury } from "@fne/football";
import ovrByPosFactory from "./ovrByPosFactory.ts";

// See analysis/team-ovr-football

const intercept = -86.54640888008547;

// minLength - number of players at this position who typically play in a game, barring injuries. These are the only players used when wholeRoster is false (normal power rankings).
const weights: Record<PrimaryPosition, number[]> = {
	QB: [0.12532827],
	RB: [0.05026595],
	TE: [0.01575013],
	WR: [0.03875859, 0.0255889, 0.0225721],
	OL: [0.0960952, 0.08972395, 0.08625102, 0.08229491, 0.06087159],
	CB: [0.06117803, 0.05999902],
	S: [0.04259323, 0.03714586],
	LB: [0.06662287, 0.04751449],
	DL: [0.14884036, 0.10259512, 0.09146753, 0.03329344],
	K: [0.03444709],
	P: [0.01899517],
};

const scale = (predictedMOV: number) => {
	// Translate from -10/10 to 0/100 scale
	const rawOVR = (predictedMOV * 100) / 20 + 42;
	return Math.round(rawOVR);
};

const { ovr: ovrOfPlayers, prepareWholeRoster } = ovrByPosFactory(
	weights,
	intercept,
	scale,
);

type Player = {
	injury: PlayerInjury;
	ratings: {
		ovr: number;
		ovrs?: Record<string, number> | undefined;
		pos: string;
	};

	// Only needed with wholeRoster
	value?: number;
};

type Options = {
	// When defined, only healthy players and players playing through injury are included
	accountForInjuredPlayers?: {
		numDaysInFuture: number;
		playThroughInjuries: [number, number];
	};
	onlyPos?: string;
	playoffs?: boolean;
	rating?: string;
	wholeRoster?: boolean;
};

type InjuryOptions = NonNullable<Options["accountForInjuredPlayers"]>;

// Returns new objects, because scaling in place would lower the caller's ratings, compounding on every call
const scaleRatings = (p: Player, factor: number): Player => {
	const { ovrs } = p.ratings;
	return {
		...p,
		ratings: {
			...p.ratings,
			ovr: p.ratings.ovr * factor,
			ovrs: ovrs
				? Object.fromEntries(
						Object.entries(ovrs).map(([key, value]) => [key, value * factor]),
					)
				: undefined,
		},
	};
};

// Drops players who are too injured to play, and lowers the ratings of players playing through an injury
const applyInjuries = (
	players: Player[],
	{ numDaysInFuture, playThroughInjuries }: InjuryOptions,
	playoffs: boolean | undefined,
) => {
	const maxGamesRemaining = playThroughInjuries[playoffs ? 1 : 0];
	return players.flatMap((p) => {
		const gamesRemaining = p.injury.gamesRemaining - numDaysInFuture;
		if (gamesRemaining <= 0) {
			return [p];
		}
		if (gamesRemaining <= maxGamesRemaining) {
			return [scaleRatings(p, playThroughInjuriesFactor(gamesRemaining))];
		}
		return [];
	});
};

// pos is used for position-specific rankings
// wholeRoster=true is used for computing team value of the whole roster, like for determining who to draft or sign
const ovr = (players: Player[], options: Options = {}) => {
	const players2 = options.accountForInjuredPlayers
		? applyInjuries(players, options.accountForInjuredPlayers, options.playoffs)
		: players;

	return ovrOfPlayers(players2, options);
};

export default ovr;

export { prepareWholeRoster };
