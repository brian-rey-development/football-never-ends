import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { Player } from "../../../common/types/player.ts";
import type { TradeSummary, TradeTeams } from "../../../common/types/trade.ts";
import { orderBy } from "../../../common/utils.ts";
import isUntradable from "./isUntradable.ts";
import { pickStockOffender } from "./pickStock.ts";
import { MAX_FUTURE_FIRSTS_OWED } from "./tradeIntent.ts";
import { otherSide, SIDES, type Side, type TradePair } from "./sides.ts";
import { pickDesc } from "../../util/pickDesc.ts";
import { formatAll } from "../player/format/index.ts";
import { getUserValue } from "../player/userValue.ts";
import { loadUserValueInputs } from "../player/userValue.ts";
import getPayroll from "../team/getPayroll.ts";
import ovr from "../team/ovr.ts";

const getTeamOvr = async (playersRaw: Player[]) => {
	const players = await formatAll(playersRaw, {
		attrs: ["injury", "value"],
		fuzz: true,
		ratings: ["ovr", "pos", "ovrs"],
		season: g.get("season"),
	});

	return ovr(players);
};

type SummaryIds = {
	tids: Readonly<TradePair<number>>;
	pids: Readonly<TradePair<number[]>>;
	dpids: Readonly<TradePair<number[]>>;
};

const emptySummaryTeam = (): TradeSummary["teams"][number] => ({
	name: "",
	ovrAfter: 0,
	ovrBefore: 0,
	payrollAfterTrade: 0,
	payrollBeforeTrade: 0,
	picks: [],
	total: 0,
	trade: [],
});

const isTradedPlayer = (ids: SummaryIds, i: Side, p: Player) =>
	ids.pids[i].includes(p.pid) && !isUntradable(p).untradable;

const fillTradePlayers = async (
	s: TradeSummary,
	ids: SummaryIds,
	i: Side,
	playersBefore: Player[],
) => {
	const playersOrdered = orderBy(
		playersBefore.filter((p) => isTradedPlayer(ids, i, p)),
		(p) => getUserValue(p),
		"desc",
	);
	const players = await formatAll(playersOrdered, {
		attrs: ["pid", "name", "contract", "draft"],
		season: g.get("season"),
		fuzz: true,
	});
	const side = s.teams[i];
	side.trade = players;
	side.total = players.reduce((memo, p) => memo + p.contract.amount, 0);
};

const fillTradePicks = async (s: TradeSummary, ids: SummaryIds, i: Side) => {
	const picks = await idb.cache.draftPicks.indexGetAll(
		"draftPicksByTid",
		ids.tids[i],
	);
	for (const dp of picks) {
		if (ids.dpids[i].includes(dp.dpid)) {
			s.teams[i].picks.push({
				dpid: dp.dpid,
				desc: await pickDesc(dp, "short"),
				pick: dp.pick,
				round: dp.round,
				season: dp.season,
			});
		}
	}
};

const addToRosterAfter = (
	playersAfter: [Player[], Player[]],
	ids: SummaryIds,
	i: Side,
	playersBefore: Player[],
) => {
	const j = otherSide(i);
	playersAfter[j].push(
		...playersBefore.filter((p) => !isTradedPlayer(ids, i, p)),
	);
	playersAfter[i].push(
		...playersBefore.filter((p) => isTradedPlayer(ids, i, p)),
	);
};

const loadRoster = (tid: number) =>
	idb.cache.players.indexGetAll("playersByTid", tid);

const fillOvrAfter = async (
	s: TradeSummary,
	playersAfter: [Player[], Player[]],
) => {
	for (const i of SIDES) {
		s.teams[i].ovrAfter = await getTeamOvr(playersAfter[i]);
	}
};

// Calculate properties of the trade
const fillTradeAssets = async (
	s: TradeSummary,
	ids: SummaryIds,
	withOvr: boolean,
) => {
	await loadUserValueInputs();
	const playersAfter: [Player[], Player[]] = [[], []];
	for (const i of SIDES) {
		const playersBefore = await loadRoster(ids.tids[i]);
		await fillTradePlayers(s, ids, i, playersBefore);
		await fillTradePicks(s, ids, i);
		if (withOvr) {
			s.teams[otherSide(i)].ovrBefore = await getTeamOvr(playersBefore);
		}
		addToRosterAfter(playersAfter, ids, i, playersBefore);
	}
	if (withOvr) {
		await fillOvrAfter(s, playersAfter);
	}
};

const computeSalaryRatio = (s: TradeSummary, j: Side) => {
	const k = otherSide(j);
	if (s.teams[j].total > 0) {
		return Math.floor((100 * s.teams[k].total) / s.teams[j].total);
	}
	if (s.teams[k].total > 0) {
		return Infinity;
	}
	return 100;
};

const teamName = (tid: number) => {
	const info = g.get("teamInfoCache")[tid];
	return `${info?.region} ${info?.name}`;
};

const fillPayrolls = async (s: TradeSummary, ids: SummaryIds) => {
	const overCap: [boolean, boolean] = [false, false];
	const ratios: [number, number] = [0, 0];
	for (const j of SIDES) {
		const side = s.teams[j];
		side.name = teamName(ids.tids[j]);
		ratios[j] = computeSalaryRatio(s, j);

		side.payrollBeforeTrade = (await getPayroll(ids.tids[j])) / 1000;
		side.payrollAfterTrade =
			side.payrollBeforeTrade + s.teams[otherSide(j)].total - side.total;
		overCap[j] = side.payrollAfterTrade > g.get("salaryCap") / 1000;
	}
	return { overCap, ratios };
};

type CapChecks = { ratios: [number, number]; overCap: [boolean, boolean] };

const isSoftCapViolation = ({ ratios, overCap }: CapChecks) => {
	const match = g.get("softCapTradeSalaryMatch");
	return (
		g.get("salaryCapType") === "soft" &&
		((ratios[0] > match && overCap[0]) || (ratios[1] > match && overCap[1]))
	);
};

const overCapAndIncreasing = (s: TradeSummary, overCap: boolean[], i: Side) =>
	overCap[i] && s.teams[i].payrollAfterTrade > s.teams[i].payrollBeforeTrade;

const isHardCapViolation = (s: TradeSummary, overCap: boolean[]) =>
	g.get("salaryCapType") === "hard" &&
	(overCapAndIncreasing(s, overCap, 0) || overCapAndIncreasing(s, overCap, 1));

const applySoftCapWarning = (s: TradeSummary, ratios: CapChecks["ratios"]) => {
	const match = g.get("softCapTradeSalaryMatch");
	// Which team is at fault?
	const j = ratios[0] > match ? 0 : 1;
	s.warning = `The ${s.teams[j].name} are over the salary cap, so the players it receives must have a combined salary of less than ${match}% of the salaries of the players it trades away.  Currently, that value is ${ratios[j]}%.`;
	s.warningAmount = ratios[j];
};

const applyHardCapWarning = (s: TradeSummary, overCap: boolean[]) => {
	const j = overCapAndIncreasing(s, overCap, 0) ? 0 : 1;
	const { name, payrollAfterTrade, payrollBeforeTrade } = s.teams[j];
	const amountIncrease = payrollAfterTrade - payrollBeforeTrade;
	const amountOverCap = payrollAfterTrade - g.get("salaryCap") / 1000;
	s.warning = `This trade is not allowed because it increases the payroll of the ${name} by ${helpers.formatCurrency(amountIncrease, "M")} and puts them over the salary cap by ${helpers.formatCurrency(amountOverCap, "M")}.`;
	s.warningAmount = amountOverCap;
};

const applyCapWarning = (s: TradeSummary, checks: CapChecks) => {
	if (isSoftCapViolation(checks)) {
		applySoftCapWarning(s, checks.ratios);
	} else if (isHardCapViolation(s, checks.overCap)) {
		applyHardCapWarning(s, checks.overCap);
	}
};

const toSummaryIds = (teams: TradeTeams): SummaryIds => ({
	tids: [teams[0].tid, teams[1].tid],
	pids: [teams[0].pids, teams[1].pids],
	dpids: [teams[0].dpids, teams[1].dpids],
});

// Every trade the user proposes, asks an AI GM to balance or is offered comes through here, so this is where the rule reaches them
const applyPickStockWarning = async (s: TradeSummary, teams: TradeTeams) => {
	const offender = s.warning ? undefined : await pickStockOffender(teams);
	if (offender !== undefined) {
		s.warning = `The ${s.teams[offender].name} would owe more than ${MAX_FUTURE_FIRSTS_OWED} of their own future first round picks, and their owner does not allow that.`;
	}
};

/**
 * Create a summary of the trade, for eventual display to the user.
 *
 * @memberOf core.trade
 * @param {Array.<Object>} teams Array of objects containing the assets for the two teams in the trade. The first object is for the user's team and the second is for the other team. Values in the objects are tid (team ID), pids (player IDs) and dpids (draft pick IDs).
 * @param {boolean=} options.withOvr When false, skips building team ovr before and after (both stay 0), which callers that only need the cap warning do not need.
 * @return {Promise.Object} Resolves to an object containing the trade summary.
 */
const summary = async (
	teams: TradeTeams,
	{ withOvr = true }: { withOvr?: boolean } = {},
): Promise<TradeSummary> => {
	const ids = toSummaryIds(teams);
	const s: TradeSummary = {
		teams: [emptySummaryTeam(), emptySummaryTeam()],
	};

	await fillTradeAssets(s, ids, withOvr);
	applyCapWarning(s, await fillPayrolls(s, ids));
	await applyPickStockWarning(s, teams);
	return s;
};

export default summary;
