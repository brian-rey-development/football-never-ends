import { PLAYER } from "../../common/constants.ts";
import type { WatchedCollege, WatchedPlayer, WatchStatus } from "@fne/football";
import type { CollegeTeam } from "@fne/college";
import type { Player } from "../../common/types/player.ts";
import { getContractSummary } from "../core/contract/index.ts";
import college from "../core/college/index.ts";
import g from "../util/g.ts";
import { classLabelOf } from "./collegeFlagged.ts";
import { getStarterOvrs } from "./footballRoster/league.ts";
import {
	estimateOf,
	injuryOf,
	loadScouting,
	moodOf,
	recordOf,
} from "./footballMarket/index.ts";

const statusOf = (tid: number): WatchStatus => {
	if (tid === PLAYER.RETIRED) {
		return "retired";
	}
	if (tid === PLAYER.FREE_AGENT) {
		return "freeAgent";
	}
	return tid >= 0 ? "team" : "prospect";
};

// A free agent's number is what he would ask the user, everyone else's is the contract he is on
const termsOf = async (p: Player, status: WatchStatus) => {
	if (status === "freeAgent") {
		const { asking } = await moodOf(p);
		return { amount: asking, exp: getContractSummary(p)?.exp };
	}
	if (status !== "team") {
		return { amount: undefined, exp: undefined };
	}
	const contract = getContractSummary(p);
	return { amount: contract?.amount, exp: contract?.exp };
};

type WatchedRow = Omit<WatchedPlayer, "starterOvr">;

const watchedRow = async (p: Player): Promise<WatchedRow> => {
	const status = statusOf(p.tid);
	const { pos, ovr, pot } = estimateOf(p);
	const age = (p.diedYear ?? g.get("season")) - p.born.year;
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos,
		age,
		tid: p.tid,
		status,
		draftYear: p.draft.year,
		ovr,
		pot,
		injury: injuryOf(p),
		list: p.watch ?? 0,
		...recordOf(p),
		...(await termsOf(p, status)),
		note: p.note,
	};
};

// What stands in for the ability of a college player no pro team may scout yet: the whole scale, which reads as not evaluated
export const NOT_EVALUATED = { est: 50, lo: 0, hi: 100 };

const collegeOf = (
	p: Player,
	teams: CollegeTeam[],
	eligible: boolean,
): WatchedCollege => {
	const team = teams.find((t) => t.ctid === p.collegeCareer?.ctid);
	return {
		abbrev: team?.abbrev ?? "",
		name: team?.name ?? "",
		classLabel: classLabelOf(p, college.currentSeason()),
		eligible,
	};
};

// A player a pro team may scout is read as the prospect he will be, and a younger one shows nothing of how good he is
const collegeRow = async (
	p: Player,
	teams: CollegeTeam[],
): Promise<WatchedRow> => {
	const eligible = college.draftEligible(p);
	const row = await watchedRow(college.asProspect(p));
	return {
		...row,
		tid: p.tid,
		status: "college",
		draftYear: college.firstDraftYear(p),
		...(eligible ? {} : { ovr: NOT_EVALUATED, pot: undefined }),
		college: collegeOf(p, teams, eligible),
	};
};

const isWatched = (p: Player) => (p.watch ?? 0) > 0;

const collegeRows = async () => {
	const watched = (await college.userPlayers.flagged()).filter(isWatched);
	if (watched.length === 0) {
		return [];
	}
	const teams = await college.service.getTeams();
	return Promise.all(watched.map((p) => collegeRow(p, teams)));
};

// The watched players of the pro league, then the watched players still in college
export const getFootballWatchList = async (players: Player[]) => {
	await loadScouting();
	const pros = await Promise.all(players.map(watchedRow));
	const starterOvrs = await getStarterOvrs();
	return [...pros, ...(await collegeRows())].map((row): WatchedPlayer => ({
		...row,
		starterOvr: starterOvrs[row.pos],
	}));
};
