import g from "../../util/g.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import {
	getTeamOvrDiffs,
	truePerceive,
	type Perceived,
} from "../draft/runPicks.ts";
import { orderBy } from "../../../common/utils.ts";
import { last } from "@fne/kernel";
import { getContractDemand } from "../contract/index.ts";
import { POSITION_GROUP } from "../executive/index.ts";
import type { TeamTraits } from "../executive/index.ts";
import type { ClubSituation } from "../team/clubSituation.ts";
import { KEY_POSITIONS_NEEDED, makeCanSign } from "./canSign.ts";
import { fillRank, leanRank } from "./traitRank.ts";

export { KEY_POSITIONS_NEEDED };

const ageOf = (p: PlayerWithoutKey) => g.get("season") - p.born.year;

const rankKey = (
	diff: number,
	p: PlayerWithoutKey,
	salaryCap: number,
	team: TeamTraits | undefined,
	club: ClubSituation | undefined,
) =>
	team === undefined && club === undefined
		? diff
		: leanRank(
				diff,
				{
					group: POSITION_GROUP[last(p.ratings).pos],
					age: ageOf(p),
				},
				getContractDemand(p).amount,
				salaryCap,
				team,
				club?.strategy,
			);

type CanSign = (p: PlayerWithoutKey) => boolean;

const positionOf = (p: PlayerWithoutKey) => last(p.ratings).pos;

// A healthy player at a minimum contract ends his position, because nobody the team values less at that position needs to be considered after him
const endsPosition = (p: PlayerWithoutKey, minContract: number) =>
	getContractDemand(p).amount <= minContract && p.injury.gamesRemaining === 0;

const dropAfterMinContract = <T extends PlayerWithoutKey>(
	playersByValue: T[],
) => {
	const minContract = g.get("minContract");
	const endedPositions = new Set<string>();
	return playersByValue.filter((p) => {
		const pos = positionOf(p);
		if (endedPositions.has(pos)) {
			return false;
		}
		if (endsPosition(p, minContract)) {
			endedPositions.add(pos);
		}
		return true;
	});
};

// The free agents that can change which one a team signs: those it could sign, and those who could end the position of one of them. Everybody else would be estimated and ranked only to be passed over, and with full rosters and little cap room that is nearly every free agent for nearly every team. League creation asks this of thousands of players per pick, so whether each can be signed is kept by index rather than in a set.
export const decisionCandidates = <T extends PlayerWithoutKey>(
	players: T[],
	canSign: CanSign,
): T[] => {
	const signable = players.map((p) => canSign(p));
	const positions = new Set<string>();
	for (const [i, p] of players.entries()) {
		if (signable[i]) {
			positions.add(positionOf(p));
		}
	}
	if (positions.size === 0) {
		return [];
	}
	const minContract = g.get("minContract");
	return players.filter(
		(p, i) =>
			signable[i] ||
			(positions.has(positionOf(p)) && endsPosition(p, minContract)),
	);
};

const rankByTeamOvr = <T extends PlayerWithoutKey>(
	playersOnRoster: T[],
	playersByValue: T[],
	perceive: (p: T) => Perceived,
	team: TeamTraits | undefined,
	club: ClubSituation | undefined,
) => {
	const players = dropAfterMinContract(playersByValue);
	const salaryCap = g.get("salaryCap");
	const teamOvrDiffs = getTeamOvrDiffs(playersOnRoster, players, perceive);
	const ranked = players.map((p, i) => ({
		p,
		key: rankKey(teamOvrDiffs[i]!, p, salaryCap, team, club),
	}));
	return orderBy(ranked, (x) => x.key, "desc").map((x) => x.p);
};

// Picks among the candidates it is given. With perceive, the team ranks players by its own estimate of them. Without it, candidates should be sorted - best players first, worst players last - and are taken at their true ratings, like when creating a new league.
export const pickAmong = <T extends PlayerWithoutKey>(
	playersOnRoster: T[],
	candidates: T[],
	canSign: CanSign,
	perceive?: (p: T) => Perceived,
	team?: TeamTraits,
	club?: ClubSituation,
): T | undefined => {
	if (candidates.length === 0) {
		return;
	}
	// A football club leans its value of a player by his age, to its direction. Most free agents tie at no gain in team rating, and this order decides among them.
	const valueOf = (p: T, see: (p: T) => Perceived) =>
		club === undefined
			? see(p).value
			: fillRank(see(p).value, ageOf(p), club.strategy);
	const byValue = perceive
		? orderBy(candidates, (p) => valueOf(p, perceive), "desc")
		: candidates;
	const ranked = rankByTeamOvr(
		playersOnRoster,
		byValue,
		perceive ?? truePerceive,
		team,
		club,
	);
	return ranked.find(canSign);
};

// Find the best available free agent for a team.
// team carries the GM's traits and is left out for the user's team, disabled teams and every sport but football. club is the team's direction and market, also football only.
const getBest = <T extends PlayerWithoutKey>(
	playersOnRoster: T[],
	playersAvailable: T[],
	payroll?: number,
	perceive?: (p: T) => Perceived,
	team?: TeamTraits,
	club?: ClubSituation,
): T | undefined => {
	const canSign = makeCanSign(playersOnRoster, payroll, team, club);
	const candidates = decisionCandidates(playersAvailable, canSign);
	return pickAmong(playersOnRoster, candidates, canSign, perceive, team, club);
};

export default getBest;
