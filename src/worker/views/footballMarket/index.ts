import type {
	NegotiationEstimate,
	MarketMood,
	MarketPlayer,
	MarketSigning,
} from "../../../common/footballMarket.ts";
import { type RosterSlot, stat, type StatTotals } from "@fne/football";
import type { PlayerRatings } from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import { processPlayerStats } from "../../../common/processPlayerStats.ts";
import { getContractSummary } from "../../core/contract/index.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { ovrEstimate, potEstimate } from "../footballProfile/estimates.ts";
import { seasonTotals } from "../footballProfile/pool.ts";
import { getSlots } from "../footballRoster/league.ts";
import moodInfos from "../../core/player/moodInfos.ts";
import { getUserEstimate } from "../../core/scouting/estimate/levels.ts";
import { loadUserScoutingLevel } from "../../core/scouting/estimate/levels.ts";
import { getRequestStates } from "../../core/scouting/summary.ts";

export type MarketTerms = {
	asking: number;
	exp: number;
	mood?: MarketMood;
	currentMood?: MarketMood;
	salary?: number;
	signing?: MarketSigning;
	rookie?: boolean;
	asOf?: number;
};

const lastRow = (p: Player) => p.ratings.at(-1) as PlayerRatings;

// A signing from a past free agency is shown as he was then, not with the ratings he grew into since
const rowAsOf = (p: Player, season: number | undefined) =>
	season === undefined
		? lastRow(p)
		: (p.ratings.findLast((row) => row.season <= season) ?? lastRow(p));

// A free agent signed in midseason may have no games yet this year, so his record is the last season he played
const lastSeasonOf = (p: Player) =>
	p.stats.findLast((row) => !row.playoffs && (row.gp ?? 0) > 0)?.season;

export const injuryOf = (p: Player) =>
	p.injury.gamesRemaining > 0
		? { type: p.injury.type, gamesRemaining: p.injury.gamesRemaining }
		: undefined;

export const keyStatsOf = (totals: StatTotals) =>
	String(
		processPlayerStats(totals, ["keyStats"], undefined, () =>
			g.get("fantasyPoints"),
		).keyStats ?? "",
	);

export const recordOf = (p: Player) => {
	const lastSeason = lastSeasonOf(p);
	if (lastSeason === undefined) {
		return { lastSeason, gp: 0, av: 0, keyStats: "" };
	}
	const totals = seasonTotals(p, lastSeason);
	return {
		lastSeason,
		gp: stat(totals, "gp"),
		av: Math.round(stat(totals, "av")),
		keyStats: keyStatsOf(totals),
	};
};

export const marketRow = (p: Player, terms: MarketTerms): MarketPlayer => {
	const row = rowAsOf(p, terms.asOf);
	const e = getUserEstimate(p, row);
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos: row.pos,
		age: (terms.asOf ?? g.get("season")) - p.born.year,
		tid: p.tid,
		ovr: ovrEstimate(e),
		pot: potEstimate(e),
		injury: injuryOf(p),
		watch: (p.watch ?? 0) > 0,
		...recordOf(p),
		asking: terms.asking,
		exp: terms.exp,
		mood: terms.mood,
		currentMood: terms.currentMood,
		salary: terms.salary,
		rookie: terms.rookie ?? false,
		signing: terms.signing,
		scouting: undefined,
	};
};

// Adds what a scouting report on each row would cost, for lists the user can scout from
export const withScouting = async (
	players: readonly Player[],
	rows: MarketPlayer[],
): Promise<MarketPlayer[]> => {
	const { enabled, states } = await getRequestStates([...players]);
	const userTid = g.get("userTid");
	return rows.map((row) => ({
		...row,
		scouting: enabled && row.tid !== userTid ? states.get(row.pid) : undefined,
	}));
};

const marketMood = ({
	willing,
	probWilling,
	traits,
}: MarketMood): MarketMood => ({ willing, probWilling, traits });

export const moodOf = async (p: Player, contractAmount?: number) => {
	const { user, current } = await moodInfos(p, { contractAmount });
	return {
		mood: marketMood(user),
		currentMood: current ? marketMood(current) : undefined,
		asking: user.contractAmount,
	};
};

// Where the user's roster stands at each position, with the league's average starter there as the bar a signing has to clear
export const userPositions = async (): Promise<RosterSlot[]> => {
	const tid = g.get("userTid");
	const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
	return getSlots(
		tid,
		roster.map((p) => ({
			pos: lastRow(p).pos,
			salary: getContractSummary(p)?.amount ?? 0,
		})),
	);
};

// The last season of his most recent contract, which is what he earned before this negotiation
export const lastSalary = (p: Player) => p.contracts.at(-1)?.amounts.at(-1);

export const estimateOf = (p: Player): NegotiationEstimate => {
	const row = lastRow(p);
	const e = getUserEstimate(p, row);
	return { pos: row.pos, ovr: ovrEstimate(e), pot: potEstimate(e) };
};

// Only a player the user is re-signing can be on the rookie contract he was drafted with
export const isRookieDeal = (p: Player) =>
	getContractSummary(p)?.rookie === true;

export const contractExp = (p: Player) =>
	getContractSummary(p)?.exp ?? g.get("season");

export const loadScouting = () => loadUserScoutingLevel();
