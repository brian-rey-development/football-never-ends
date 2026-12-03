import type { Player } from "../../common/types/player.ts";
import type { Team } from "../../common/types/team.ts";
import { last } from "@fne/kernel";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import helpers from "../../worker/util/helpers.ts";
import {
	getOwedContracts,
	getPayrollAmount,
} from "../../worker/core/contract/index.ts";
import { KEY_POSITIONS_NEEDED } from "../../worker/core/freeAgents/canSign.ts";

// What the strategy gate reads of a team at the start of the next preseason, after its offseason
export type StrategyFields = {
	// The direction decided after the season of the row
	strategy: Team["strategy"];
	rosterAge: number;
	// 1 is the largest market
	popRank: number;
	// Salary of the next season still owed to players the team released
	deadMoney: number;
	// Key positions with nobody on the roster
	emptyKeyPositions: number;
};

const meanAge = (roster: readonly Player[]) =>
	roster.reduce((total, p) => total + g.get("season") - p.born.year, 0) /
	roster.length;

// Preseason development can move a player to another position before the roster is read, so a player counts at the position he ended the offseason at
const offseasonPos = (p: Player) =>
	(p.ratings.findLast((row) => row.season < g.get("season")) ?? last(p.ratings))
		.pos;

const countEmptyKeyPositions = (roster: readonly Player[]) => {
	const held = new Set(roster.map(offseasonPos));
	return Object.keys(KEY_POSITIONS_NEEDED).filter((pos) => !held.has(pos))
		.length;
};

const deadMoneyOf = async (tid: number) =>
	(await getOwedContracts(tid)).reduce(
		(total, { contract }) => total + getPayrollAmount(contract),
		0,
	);

export const collectStrategyFields = async (
	tid: number,
	roster: readonly Player[],
): Promise<StrategyFields | undefined> => {
	const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
	const index = teams.findIndex((t) => t.tid === tid);
	const t = teams[index];
	if (!t) {
		return;
	}
	return {
		strategy: t.strategy,
		rosterAge: meanAge(roster),
		popRank: helpers.getPopRanks(teams)[index]!,
		deadMoney: await deadMoneyOf(tid),
		emptyKeyPositions: countEmptyKeyPositions(roster),
	};
};
