import { clamp } from "@fne/kernel";
import { getContractSummaryOrThrow } from "../contract/index.ts";
import { PHASE } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import logEvent from "../../util/logEvent.ts";
import { toUI } from "../../util/toUI.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Team, TeamSeason } from "../../../common/types/team.ts";
import type { TradeEventTeams } from "../../../common/types/events.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import { getTeammateJerseyNumbers } from "../player/genJerseyNumber.ts";
import { recomputeLocalUITeamOvrs } from "../../util/recomputeLocalUITeamOvrs.ts";
import { runHook } from "../executive/index.ts";
import { otherSide, SIDES, type Side, type TradePair } from "./sides.ts";
import genJerseyNumber from "../player/genJerseyNumber.ts";
import setJerseyNumber from "../player/setJerseyNumber.ts";
import { loadUserValueInputs } from "../player/userValue.ts";
import { getUserValue } from "../player/userValue.ts";

type UndoInfoPlayer = {
	jerseyNumber: string | undefined;
	ptModifier: number;
	rosterOrder: number;
};
type UndoInfoTeams = {
	depth?: Team["depth"];
	numPlayersTradedAway?: TeamSeason["numPlayersTradedAway"];
};

type TradeIds = {
	tids: TradePair<number>;
	pids: TradePair<number[]>;
	dpids: TradePair<number[]>;
};

type TradeRecord = {
	teams: TradeEventTeams;
	playerTransactionInfo: Map<Player, { fromTid: number }>;
	undoInfoPlayers: Map<number, UndoInfoPlayer>;
	undoInfoTeams: TradePair<UndoInfoTeams>;
};

const getTeamSeason = (tid: number) =>
	idb.cache.teamSeasons.indexGet("teamSeasonsBySeasonTid", [
		g.get("season"),
		tid,
	]);

const recordSendingTeamUndoInfo = async (
	ids: TradeIds,
	record: TradeRecord,
	j: Side,
) => {
	const teamSeason =
		ids.pids[j].length > 0 ? await getTeamSeason(ids.tids[j]) : undefined;
	const undoInfoTeam = record.undoInfoTeams[j];
	undoInfoTeam.depth = (await idb.cache.teams.get(ids.tids[j]))?.depth;
	if (teamSeason) {
		undoInfoTeam.numPlayersTradedAway = teamSeason.numPlayersTradedAway;
	}

	return teamSeason;
};

// Other traded players coming along with this one, if they haven't been processed yet, so their current number doesn't get stolen before they get processed
const pendingJerseyNumbers = (
	ids: TradeIds,
	p: Player,
	players: Player[],
	k: Side,
) =>
	players
		.filter((p2) => p2.pid !== p.pid && p2.tid !== ids.tids[k])
		.map((p2) => helpers.getJerseyNumber(p2))
		.filter((number) => number !== undefined);

const reassignJerseyNumber = async (
	ids: TradeIds,
	p: Player,
	players: Player[],
	k: Side,
) => {
	// If two players being traded for each other have the same jersey number, that shouldn't be treated as conflict and they should be able to keep their jersey numbers - that's what the pids[k] part does.
	// Recompute this for every player, otherwise two incoming players could pick the same jersey number.
	const teamJerseyNumbers = await getTeammateJerseyNumbers(p.tid, [
		p.pid,
		...ids.pids[k],
	]);
	teamJerseyNumbers.push(...pendingJerseyNumbers(ids, p, players, k));

	setJerseyNumber(p, await genJerseyNumber(p, teamJerseyNumbers));
};

const buildPlayerAsset = (
	p: Player,
	contract: ReturnType<typeof getContractSummaryOrThrow>,
	duringSeason: boolean,
) => ({
	pid: p.pid,
	name: `${p.firstName} ${p.lastName}`,
	contract,
	ratingsIndex: p.ratings.length - 1,
	statsIndex: p.stats.length - (duringSeason ? 0 : 1), // Used to always have 1 subtracted from it until addStatsRow was removed. This is kind of weird - statsIndex references the first stats row for the new team for trades before the playoffs end, and the last stats row for the old team for trades after the playoffs. This logic is kept just to maintain backwards compatibility, it's handled in tradeSummary.ts too.
});

const countAsTradedAway = (
	teamSeason: TeamSeason | undefined,
	p: Player,
	contract: ReturnType<typeof getContractSummaryOrThrow>,
) => {
	// Players who were just drafted were never really part of the team, so they don't count either
	const justDrafted = helpers.justDrafted(
		{ draft: p.draft, contract },
		g.get("phase"),
		g.get("season"),
	);
	if (teamSeason && !justDrafted) {
		// Bad players do not actually count as a "player traded away"
		teamSeason.numPlayersTradedAway += helpers.sigmoid(
			p.valueNoPot / 100,
			30,
			0.47,
		);
	}
};

const getUndoInfo = (p: Player): UndoInfoPlayer => ({
	jerseyNumber: p.jerseyNumber,
	ptModifier: p.ptModifier,
	rosterOrder: p.rosterOrder,
});

type PlayerMove = {
	ids: TradeIds;
	record: TradeRecord;
	players: Player[];
	j: Side;
	teamSeason: TeamSeason | undefined;
};

const movePlayer = async (move: PlayerMove, p: Player) => {
	const { ids, record, players, j } = move;
	const k = otherSide(j);
	const duringSeason = g.get("phase") <= PHASE.PLAYOFFS;

	record.undoInfoPlayers.set(p.pid, getUndoInfo(p));
	p.tid = ids.tids[k];

	// Put back right away, so the jersey number lookup for the next incoming player finds this one on its new team
	await idb.cache.players.put(p);
	p.ptModifier = 1; // Reset
	if (duringSeason) {
		await reassignJerseyNumber(ids, p, players, k);
	}

	record.playerTransactionInfo.set(p, { fromTid: ids.tids[j] });
	const contract = getContractSummaryOrThrow(p);
	record.teams[k].assets.push(buildPlayerAsset(p, contract, duringSeason));
	countAsTradedAway(move.teamSeason, p, contract);
};

const movePlayers = async (
	ids: TradeIds,
	record: TradeRecord,
	j: Side,
	teamSeason: TeamSeason | undefined,
) => {
	const players = await idb.merged.players.getAll({ pids: ids.pids[j] });
	if (players.length !== ids.pids[j].length) {
		throw new Error("Invalid pid");
	}

	const playersToSave = [];
	for (const p of players) {
		await movePlayer({ ids, record, players, j, teamSeason }, p);
		playersToSave.push(p);
	}
	await idb.cache.players.putAll(playersToSave);
};

const moveDraftPicks = async (ids: TradeIds, record: TradeRecord, j: Side) => {
	const k = otherSide(j);
	const draftPicksToSave = [];
	for (const dpid of ids.dpids[j]) {
		const dp = await idb.cache.draftPicks.get(dpid);
		if (!dp) {
			throw new Error("Invalid dpid");
		}
		dp.tid = ids.tids[k];
		draftPicksToSave.push(dp);

		record.teams[k].assets.push({
			dpid: dp.dpid,
			season: dp.season,
			round: dp.round,
			originalTid: dp.originalTid,
		});
	}
	await idb.cache.draftPicks.putAll(draftPicksToSave);
};

const moveAssets = async (ids: TradeIds, record: TradeRecord) => {
	for (const j of SIDES) {
		const teamSeason = await recordSendingTeamUndoInfo(ids, record, j);
		await movePlayers(ids, record, j, teamSeason);

		if (teamSeason) {
			await idb.cache.teamSeasons.put(teamSeason);
		}

		await moveDraftPicks(ids, record, j);
	}
};

// Need to reset roserOrder for other players on roster on undo
const collectOtherPlayersUndoInfo = async (
	ids: TradeIds,
	undoInfoPlayers: Map<number, UndoInfoPlayer>,
) => {
	const undoInfoOtherPlayers = new Map<number, { rosterOrder: number }>();
	for (const j of SIDES) {
		const otherPlayers = (
			await idb.cache.players.indexGetAll("playersByTid", ids.tids[j])
		).filter((p) => !undoInfoPlayers.has(p.pid));
		for (const p of otherPlayers) {
			undoInfoOtherPlayers.set(p.pid, { rosterOrder: p.rosterOrder });
		}
	}
	return undoInfoOtherPlayers;
};

const findMostValuablePlayer = async (pids: TradePair<number[]>) => {
	await loadUserValueInputs();
	let maxPlayerValue = -Infinity;
	let maxPid: number | undefined;
	for (const j of SIDES) {
		for (const pid of pids[j]) {
			const p = await idb.cache.players.get(pid);
			const playerValue = p ? getUserValue(p) : -Infinity;
			if (p && playerValue > maxPlayerValue) {
				maxPlayerValue = playerValue;
				maxPid = p.pid;
			}
		}
	}
	return { maxPlayerValue, maxPid };
};

// So his picture is shown in news feed
const bestPlayerFirst = (pids: number[], bestPid: number | undefined) =>
	bestPid === undefined
		? pids
		: [bestPid, ...pids.filter((pid) => pid !== bestPid)];

const logTradeEvent = async (ids: TradeIds, teams: TradeEventTeams) => {
	const { maxPlayerValue, maxPid } = await findMostValuablePlayer(ids.pids);

	return logEvent({
		type: "trade",
		showNotification: false,
		pids: bestPlayerFirst([...ids.pids[0], ...ids.pids[1]], maxPid),
		dpids: [...ids.dpids[0], ...ids.dpids[1]],
		tids: ids.tids,
		score: Math.round(clamp(maxPlayerValue - 40, 0, Infinity)),
		teams,
		phase: g.get("phase"),
	});
};

const attachTransactions = (
	playerTransactionInfo: TradeRecord["playerTransactionInfo"],
	eid: number,
) => {
	for (const [p, info] of playerTransactionInfo) {
		if (!p.transactions) {
			p.transactions = [];
		}
		p.transactions.push({
			season: g.get("season"),
			phase: g.get("phase"),
			tid: p.tid,
			type: "trade",
			fromTid: info.fromTid,
			eid,
		});
	}
};

type UndoAssets = {
	players: TradePair<Player[]>;
	draftPicks: TradePair<DraftPick[]>;
};

const loadDraftPicks = async (dpids: number[]) => {
	const draftPicks: DraftPick[] = [];
	for (const dpid of dpids) {
		const dp = await idb.cache.draftPicks.get(dpid);
		if (!dp) {
			return undefined;
		}
		draftPicks.push(dp);
	}
	return draftPicks;
};

const loadUndoSide = async (ids: TradeIds, i: Side) => {
	const j = otherSide(i);
	const players = await idb.merged.players.getAll({ pids: ids.pids[i] });
	const playersMoved =
		players.length === ids.pids[i].length &&
		players.every((p) => p.tid === ids.tids[j]);
	if (!playersMoved) {
		return undefined;
	}

	const draftPicks = await loadDraftPicks(ids.dpids[i]);
	return draftPicks?.every((dp) => dp.tid === ids.tids[j])
		? { players, draftPicks }
		: undefined;
};

const collectUndoAssets = async (
	ids: TradeIds,
): Promise<UndoAssets | undefined> => {
	const side0 = await loadUndoSide(ids, 0);
	if (!side0) {
		return undefined;
	}
	const side1 = await loadUndoSide(ids, 1);
	if (!side1) {
		return undefined;
	}
	return {
		players: [side0.players, side1.players],
		draftPicks: [side0.draftPicks, side1.draftPicks],
	};
};

const revertPlayer = (
	p: Player,
	tid: number,
	undoInfoPlayers: Map<number, UndoInfoPlayer>,
	eid: number,
) => {
	p.tid = tid;
	p.transactions = p.transactions?.filter(
		(row) => row.type !== "trade" || row.eid !== eid,
	);

	const info = undoInfoPlayers.get(p.pid);
	if (info) {
		Object.assign(p, info);
	}
};

const revertAssets = async (
	ids: TradeIds,
	assets: UndoAssets,
	undoInfoPlayers: Map<number, UndoInfoPlayer>,
	eid: number,
) => {
	for (const i of SIDES) {
		for (const p of assets.players[i]) {
			revertPlayer(p, ids.tids[i], undoInfoPlayers, eid);
		}
		await idb.cache.players.putAll(assets.players[i]);

		for (const dp of assets.draftPicks[i]) {
			dp.tid = ids.tids[i];
		}
		await idb.cache.draftPicks.putAll(assets.draftPicks[i]);
	}
};

const restoreDepth = async (tid: number, depth: Team["depth"]) => {
	const t = await idb.cache.teams.get(tid);
	if (t) {
		t.depth = depth;
		await idb.cache.teams.put(t);
	}
};

const restoreNumPlayersTradedAway = async (tid: number, count: number) => {
	const teamSeason = await getTeamSeason(tid);
	if (teamSeason) {
		teamSeason.numPlayersTradedAway = count;
		await idb.cache.teamSeasons.put(teamSeason);
	}
};

const restoreTeamsState = async (
	ids: TradeIds,
	undoInfoTeams: TradePair<UndoInfoTeams>,
) => {
	for (const i of SIDES) {
		const { depth, numPlayersTradedAway } = undoInfoTeams[i];
		if (depth) {
			await restoreDepth(ids.tids[i], depth);
		}
		if (numPlayersTradedAway !== undefined) {
			await restoreNumPlayersTradedAway(ids.tids[i], numPlayersTradedAway);
		}
	}
};

type UndoContext = {
	ids: TradeIds;
	record: TradeRecord;
	undoInfoOtherPlayers: Map<number, { rosterOrder: number }>;
	rawTeams: TradeTeams;
	savedTrade: Awaited<ReturnType<typeof idb.cache.savedTrades.get>>;
	eid: number;
};

const restoreOtherPlayers = async (
	undoInfoOtherPlayers: UndoContext["undoInfoOtherPlayers"],
) => {
	for (const [pid, info] of undoInfoOtherPlayers) {
		const p = await idb.cache.players.get(pid);
		if (p) {
			Object.assign(p, info);
			await idb.cache.players.put(p);
		}
	}
};

const restoreTradeNegotiation = async (context: UndoContext) => {
	await idb.cache.trade.put({ rid: 0, teams: context.rawTeams });
	if (context.savedTrade !== undefined) {
		await idb.cache.savedTrades.put(context.savedTrade);
	}
};

const announceUndo = async (eid: number) => {
	await runHook("onTradeUndone", eid);
	await idb.cache.events.delete(eid);

	void toUI("realtimeUpdate", [["playerMovement", "undoTrade"]]);
	void recomputeLocalUITeamOvrs();
};

const undoTrade = async (context: UndoContext) => {
	const { ids, record, eid } = context;

	const assets = await collectUndoAssets(ids);
	if (!assets) {
		return false;
	}

	await revertAssets(ids, assets, record.undoInfoPlayers, eid);

	// Restore other various state
	await restoreOtherPlayers(context.undoInfoOtherPlayers);
	await restoreTradeNegotiation(context);
	await restoreTeamsState(ids, record.undoInfoTeams);

	await announceUndo(eid);
	return true;
};

const announceTrade = async (
	ids: TradeIds,
	teams: TradeEventTeams,
	eid: number,
	dv: number | undefined,
) => {
	await runHook("onTradeCompleted", { eid, tids: ids.tids, teams, dv });

	await toUI("realtimeUpdate", [["playerMovement"]]);
	await recomputeLocalUITeamOvrs();

	// If draft pick was changed...
	if (g.get("phase") === PHASE.DRAFT) {
		await updatePlayMenu();
	}
};

const toTradeIds = (rawTeams: TradeTeams): TradeIds => ({
	tids: [rawTeams[0].tid, rawTeams[1].tid],
	pids: [rawTeams[0].pids, rawTeams[1].pids],
	dpids: [rawTeams[0].dpids, rawTeams[1].dpids],
});

const createTradeRecord = (): TradeRecord => ({
	teams: [{ assets: [] }, { assets: [] }],
	playerTransactionInfo: new Map(),
	undoInfoPlayers: new Map(),
	undoInfoTeams: [{}, {}],
});

const applyTrade = async (rawTeams: TradeTeams, dv: number | undefined) => {
	const ids = toTradeIds(rawTeams);
	const record = createTradeRecord();

	await moveAssets(ids, record);
	const undoInfoOtherPlayers = await collectOtherPlayersUndoInfo(
		ids,
		record.undoInfoPlayers,
	);
	const eid = await logTradeEvent(ids, record.teams);

	// Can only do this now, after we know the eid
	attachTransactions(record.playerTransactionInfo, eid);
	await announceTrade(ids, record.teams, eid, dv);
	return { ids, record, undoInfoOtherPlayers, eid };
};

const processTrade = async (
	rawTeams: TradeTeams,
	initialHash: string | undefined,
	options?: { dv?: number },
) => {
	local.undoLog.invalidate("transaction");

	const applied = await applyTrade(rawTeams, options?.dv);
	const savedTrade =
		initialHash !== undefined
			? await idb.cache.savedTrades.get(initialHash)
			: undefined;

	return () => undoTrade({ ...applied, rawTeams, savedTrade });
};

export default processTrade;
