import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import g from "../../util/g.ts";
import { getContractDemand } from "../contract/index.ts";
import { capCeiling } from "../executive/index.ts";
import type { TeamTraits } from "../executive/index.ts";
import {
	fillReserveOf,
	ROSTER_SPOTS_KEPT_FREE,
	type ClubSituation,
} from "../team/clubSituation.ts";

// In some sports, extra check for certain important rare positions in case the only one was traded away. These should only be positions with weird unique skills, where you can't replace them easily with another position. Value is the number of players that should be at each position.
export const KEY_POSITIONS_NEEDED: Record<string, number> = {
	QB: 2,
	K: 1,
	P: 1,
};

// If we already have this many injured ones, maybe don't sign another? idk
const MAX_INJURED_AT_KEY_POSITION = 4;

const countPositions = (players: PlayerWithoutKey[]) => {
	const counts: Record<string, number> = {};
	for (const p of players) {
		const pos = last(p.ratings).pos;
		counts[pos] = (counts[pos] ?? 0) + 1;
	}
	return counts;
};

const keyPositionsNeeded = (playersOnRoster: PlayerWithoutKey[]) => {
	const needed = KEY_POSITIONS_NEEDED;
	const isInjured = (p: PlayerWithoutKey) => p.injury.gamesRemaining > 0;
	const injured = countPositions(playersOnRoster.filter(isInjured));
	const healthy = countPositions(playersOnRoster.filter((p) => !isInjured(p)));
	return new Set(
		Object.keys(needed).filter((pos) => {
			const numInjured = injured[pos] ?? 0;
			const numHealthy = healthy[pos] ?? 0;
			if (numInjured >= MAX_INJURED_AT_KEY_POSITION) {
				return false;
			}
			return numHealthy === 0 || numHealthy + numInjured < needed[pos]!;
		}),
	);
};

// With a club, the ceiling also leaves out the market's reserve and what the minimum contracts that fill the roster will cost, so a team that signs to its ceiling does not end above the cap
const readLimits = (
	playersOnRoster: PlayerWithoutKey[],
	team: TeamTraits | undefined,
	club: ClubSituation | undefined,
) => ({
	minContract: g.get("minContract"),
	ceiling:
		club === undefined
			? capCeiling(g.get("salaryCap"), team)
			: capCeiling(g.get("salaryCap"), team, club.marketReserve) -
				fillReserveOf(playersOnRoster.length),
	// A key position with nobody at it is filled against the GM's own ceiling, without the club's reserves
	keyCeiling: capCeiling(g.get("salaryCap"), team),
	skipSalaryCapCheck:
		g.get("salaryCapType") === "none" &&
		Math.random() < 2 / g.get("numActiveTeams"),
	hasRoomAtMinContract:
		playersOnRoster.length < g.get("maxRosterSize") - ROSTER_SPOTS_KEPT_FREE,
});

type Limits = ReturnType<typeof readLimits>;

type SignRules = {
	limits: Limits;
	payroll: number | undefined;
	needsPosition: (pos: string) => boolean;
};

type ContractFit = {
	amount: number;
	atMinContract: boolean;
	underCap: boolean;
};

// If none of the other checks were true and we can afford this player and it's at a position we have nobody at (like hockey goalie), go for it
const canSignAtKeyPosition = (
	p: PlayerWithoutKey,
	{ amount, atMinContract, underCap }: ContractFit,
	{ limits, payroll, needsPosition }: SignRules,
) => {
	const underKeyCap =
		underCap ||
		(payroll !== undefined && amount + payroll <= limits.keyCeiling);
	return (
		p.injury.gamesRemaining === 0 &&
		(underKeyCap || atMinContract) &&
		needsPosition(last(p.ratings).pos)
	);
};

const canSignPlayer = (p: PlayerWithoutKey, rules: SignRules) => {
	const { limits, payroll } = rules;
	const { amount } = getContractDemand(p);
	const atMinContract = amount <= limits.minContract;
	const underCap =
		payroll === undefined ||
		limits.skipSalaryCapCheck ||
		amount + payroll <= limits.ceiling;
	if (atMinContract ? limits.hasRoomAtMinContract : underCap) {
		return true;
	}
	return canSignAtKeyPosition(p, { amount, atMinContract, underCap }, rules);
};

// Whether a team would sign a free agent if he were the best one left. It never depends on how good the team thinks he is, which is what lets getBest leave most free agents out before it estimates anybody.
// If payroll is not supplied, don't do salary cap check (like when creating new league).
export const makeCanSign = (
	playersOnRoster: PlayerWithoutKey[],
	payroll: number | undefined,
	team: TeamTraits | undefined,
	club?: ClubSituation,
) => {
	const limits = readLimits(playersOnRoster, team, club);
	let keyPositions: Set<string> | undefined;
	const needsPosition = (pos: string) => {
		keyPositions ??= keyPositionsNeeded(playersOnRoster);
		return keyPositions.has(pos);
	};

	return (p: PlayerWithoutKey) =>
		canSignPlayer(p, { limits, payroll, needsPosition });
};
