import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import isUntradable from "./isUntradable.ts";
import makeItWork from "./makeItWork.ts";
import processTrade from "./processTrade.ts";
import summary from "./summary.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Team } from "../../../common/types/team.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import { choice } from "../../../common/random.ts";
import type { TraitContext } from "../executive/index.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import {
	askPickShare,
	askWeight,
	availability,
	breaksPickStock,
	isFuturePick,
	lockedFirsts,
	offerThresholds,
	offerWeight,
	partnerWeights,
	pickFlow,
	playerFlow,
	type IntentTeam,
} from "./tradeIntent.ts";

const getAITeams = async () => {
	const teams = await idb.cache.teams.getAll();
	return teams.filter((t) => {
		if (t.disabled) {
			return false;
		}

		if (
			(local.autoPlayUntil || g.get("spectator")) &&
			!g.get("challengeNoTrades")
		) {
			return true;
		}
		return !g.get("userTids").includes(t.tid);
	});
};

const DEFAULT_THRESHOLDS = { playerOnly: 0.7, pickOnly: 0.85 };
const MAX_ADDED = 5;
// The ask is already one asset on the table, so a deal with intent adds fewer and stays the size of a deal without one
const MAX_ADDED_WITH_ASK = 2;
const MAX_LOPSIDED = 15;

// What the two teams of an attempt are after, read from their strategies and their GMs
type Intent = {
	own: IntentTeam;
	other: IntentTeam;
	season: number;
	phase: Phase;
	picks: DraftPick[];
	// The own firsts each of the two teams has to keep, by tid
	locked: ReadonlyMap<number, readonly number[]>;
};

type Direction = { from: IntentTeam; to: IntentTeam };

type Assets = { pids: number[]; dpids: number[] };

const NO_ASSETS: Assets = { pids: [], dpids: [] };

const intentTeamOf = (t: Team, traits: TraitContext): IntentTeam => {
	const knobs = traits.forTeam(t.tid)?.knobs;
	return knobs ? { strategy: t.strategy, knobs } : { strategy: t.strategy };
};

const loadIntent = async (
	t: Team,
	other: Team,
	traits: TraitContext,
): Promise<Intent> => {
	const picks = await idb.cache.draftPicks.getAll();
	return {
		own: intentTeamOf(t, traits),
		other: intentTeamOf(other, traits),
		season: g.get("season"),
		phase: g.get("phase"),
		picks,
		locked: new Map(
			[t.tid, other.tid].map((tid) => [tid, lockedFirsts(picks, tid)]),
		),
	};
};

const lockedOf = (intent: Intent, tid: number) => intent.locked.get(tid) ?? [];

const outbound = (intent: Intent): Direction => ({
	from: intent.own,
	to: intent.other,
});

const inbound = (intent: Intent): Direction => ({
	from: intent.other,
	to: intent.own,
});

const flowOfPlayer = (p: Player, { from, to }: Direction, intent: Intent) =>
	playerFlow(from, to, intent.season - p.born.year);

const flowOfPick = (dp: DraftPick, { from, to }: Direction, intent: Intent) =>
	pickFlow(from, to, isFuturePick(dp, intent.season, intent.phase));

// With one strategy in the league every partner weighs the same, and the draw is the unweighted one the engine always made
const choosePartner = (t: Team, others: Team[], traits: TraitContext) => {
	const weights = partnerWeights(
		intentTeamOf(t, traits),
		others.map((other) => intentTeamOf(other, traits)),
	);
	return weights.every((weight) => weight === weights[0])
		? choice(others)
		: choice(others, weights);
};

// Good players are more likely to be offered, judged by how the offering team values its own players
const choosePlayerByValue = async (
	players: Player[],
	tid: number,
	valueChangeCalculator: ValueChangeCalculator,
	scale?: (p: Player) => number,
) => {
	const weights = [];
	for (const p of players) {
		const { value } = await valueChangeCalculator.getPerception(tid, p);
		weights.push(scale ? value * scale(p) : value);
	}
	return choice(players, weights);
};

const tradablePlayers = async (tid: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", tid)).filter(
		(p) => !isUntradable(p).untradable,
	);

// A team that already owes the limit of future firsts keeps the ones it has left
const offerablePicks = async (tid: number, intent: Intent | undefined) => {
	const picks = await idb.cache.draftPicks.indexGetAll("draftPicksByTid", tid);
	if (!intent) {
		return picks;
	}
	const locked = lockedOf(intent, tid);
	return picks.filter((dp) => !locked.includes(dp.dpid));
};

type OfferDraw = {
	thresholds: { playerOnly: number; pickOnly: number };
	player: (players: Player[]) => Promise<Player | undefined>;
	pick: (picks: DraftPick[]) => DraftPick | undefined;
};

const plainDraw = (
	tid: number,
	valueChangeCalculator: ValueChangeCalculator,
): OfferDraw => ({
	thresholds: DEFAULT_THRESHOLDS,
	player: (players) => choosePlayerByValue(players, tid, valueChangeCalculator),
	pick: (picks) => choice(picks),
});

// A team offers what it prices below the market and its partner does not. A contender puts up future picks and young players, a rebuilder its veterans.
const intentDraw = (
	tid: number,
	valueChangeCalculator: ValueChangeCalculator,
	intent: Intent,
): OfferDraw => {
	const out = outbound(intent);
	return {
		thresholds: offerThresholds(offerWeight(pickFlow(out.from, out.to, true))),
		player: (players) =>
			choosePlayerByValue(players, tid, valueChangeCalculator, (p) =>
				offerWeight(flowOfPlayer(p, out, intent)),
			),
		pick: (picks) =>
			choice(picks, (dp) => offerWeight(flowOfPick(dp, out, intent))),
	};
};

const drawOffer = async (
	players: Player[],
	picks: DraftPick[],
	draw: OfferDraw,
): Promise<Assets | undefined> => {
	const r = Math.random();
	const { playerOnly, pickOnly } = draw.thresholds;
	if ((r < playerOnly || picks.length === 0) && players.length > 0) {
		const p = await draw.player(players);
		return p ? { pids: [p.pid], dpids: [] } : undefined;
	}
	if ((r < pickOnly || players.length === 0) && picks.length > 0) {
		const dp = draw.pick(picks);
		return dp ? { pids: [], dpids: [dp.dpid] } : undefined;
	}
	const p = await draw.player(players);
	const dp = draw.pick(picks);
	return p && dp ? { pids: [p.pid], dpids: [dp.dpid] } : undefined;
};

const chooseOffer = async (
	tid: number,
	valueChangeCalculator: ValueChangeCalculator,
	intent: Intent | undefined,
): Promise<Assets | undefined> => {
	const players = await tradablePlayers(tid);
	const picks = await offerablePicks(tid, intent);
	if (players.length === 0 && picks.length === 0) {
		return undefined;
	}
	const draw = intent
		? intentDraw(tid, valueChangeCalculator, intent)
		: plainDraw(tid, valueChangeCalculator);
	return drawOffer(players, picks, draw);
};

const askForPick = (
	picks: DraftPick[],
	back: Direction,
	intent: Intent,
): Assets => {
	const dp = choice(picks, (pick) => askWeight(flowOfPick(pick, back, intent)));
	return { pids: [], dpids: [dp.dpid] };
};

// The asset the team wants back, picked from what it prices above the market and its partner does not. A rebuilder asks for a pick more often and a contender for a veteran.
const chooseAsk = async (
	tid: number,
	otherTid: number,
	valueChangeCalculator: ValueChangeCalculator,
	intent: Intent,
): Promise<Assets> => {
	const back = inbound(intent);
	const picks = await offerablePicks(otherTid, intent);
	const share = askPickShare(askWeight(pickFlow(back.from, back.to, true)));
	if (Math.random() < share && picks.length > 0) {
		return askForPick(picks, back, intent);
	}
	const p = await choosePlayerByValue(
		await tradablePlayers(otherTid),
		tid,
		valueChangeCalculator,
		(player) => askWeight(flowOfPlayer(player, back, intent)),
	);
	return p ? { pids: [p.pid], dpids: [] } : NO_ASSETS;
};

// Each asset left to balance the deal has to pass both GMs, so what a contender adds is mostly picks and young players and what a rebuilder adds is mostly veterans
const heldBack = async (
	tid: number,
	direction: Direction,
	intent: Intent,
): Promise<Assets> => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const picks = await idb.cache.draftPicks.indexGetAll("draftPicksByTid", tid);
	const held = (odds: number) => Math.random() >= odds;
	return {
		pids: players
			.filter((p) => held(availability(flowOfPlayer(p, direction, intent))))
			.map((p) => p.pid),
		dpids: picks
			.filter((dp) => held(availability(flowOfPick(dp, direction, intent))))
			.map((dp) => dp.dpid),
	};
};

const plainSide = (tid: number, assets: Assets): TradeTeams[number] => ({
	dpids: [...assets.dpids],
	dpidsExcluded: [],
	pids: [...assets.pids],
	pidsExcluded: [],
	tid,
});

const intentSide = async (
	tid: number,
	assets: Assets,
	direction: Direction,
	intent: Intent,
): Promise<TradeTeams[number]> => {
	const held = await heldBack(tid, direction, intent);
	return {
		...plainSide(tid, assets),
		dpidsExcluded: [...held.dpids, ...lockedOf(intent, tid)],
		pidsExcluded: held.pids,
	};
};

const openingTeams = async (
	t: Team,
	other: Team,
	valueChangeCalculator: ValueChangeCalculator,
	intent: Intent | undefined,
): Promise<TradeTeams | undefined> => {
	const offer = await chooseOffer(t.tid, valueChangeCalculator, intent);
	if (!offer) {
		return undefined;
	}
	if (!intent) {
		return [plainSide(t.tid, offer), plainSide(other.tid, NO_ASSETS)];
	}
	const ask = await chooseAsk(t.tid, other.tid, valueChangeCalculator, intent);
	return [
		await intentSide(t.tid, offer, outbound(intent), intent),
		await intentSide(other.tid, ask, inbound(intent), intent),
	];
};

const chooseTeams = async (valueChangeCalculator: ValueChangeCalculator) => {
	const aiTeams = await getAITeams();
	if (aiTeams.length === 0) {
		return undefined;
	}
	const traits = await valueChangeCalculator.getTraits();
	const tid = traits.pickInitiator(aiTeams.map((t) => t.tid));
	const t = aiTeams.find((t2) => t2.tid === tid)!;
	const others = aiTeams.filter((t2) => t2.tid !== tid);
	if (others.length === 0) {
		return undefined;
	}
	const other = choosePartner(t, others, traits);
	const intent = await loadIntent(t, other, traits);
	return { t, other, intent };
};

// Trades of just picks and trades for nothing are usually weird
const isWeird = (teams: TradeTeams) =>
	(teams[0].pids.length === 0 && teams[1].pids.length === 0) ||
	(teams[1].pids.length === 0 && teams[1].dpids.length === 0);

// Make sure this isn't a really shitty trade
const isLopsided = async (
	teams: TradeTeams,
	valueChangeCalculator: ValueChangeCalculator,
) => {
	const dv = await valueChangeCalculator.evaluate({
		tid: teams[0].tid,
		pidsAdd: teams[1].pids,
		pidsRemove: teams[0].pids,
		dpidsAdd: teams[1].dpids,
		dpidsRemove: teams[0].dpids,
		tradingPartnerTid: undefined,
	});
	return Math.abs(dv) > MAX_LOPSIDED;
};

const isAcceptable = async (
	teams: TradeTeams,
	valueChangeCalculator: ValueChangeCalculator,
	intent: Intent | undefined,
) => {
	if (isWeird(teams) || (intent && breaksPickStock(intent.picks, teams))) {
		return false;
	}
	if ((await summary(teams, { withOvr: false })).warning) {
		return false;
	}
	return !(await isLopsided(teams, valueChangeCalculator));
};

const executeTrade = async (teams: TradeTeams) => {
	const finalTids: [number, number] = [teams[0].tid, teams[1].tid];
	await processTrade(teams, undefined);
	return finalTids;
};

const attempt = async (valueChangeCalculator: ValueChangeCalculator) => {
	const chosen = await chooseTeams(valueChangeCalculator);
	if (!chosen) {
		return false;
	}
	const { t, other, intent } = chosen;
	const teams0 = await openingTeams(t, other, valueChangeCalculator, intent);
	if (!teams0) {
		return false;
	}
	const teams = await makeItWork(teams0, {
		holdUserConstant: false,
		maxAssetsToAdd: intent ? MAX_ADDED_WITH_ASK : MAX_ADDED,
		valueChangeCalculator,
	});
	if (!teams || !(await isAcceptable(teams, valueChangeCalculator, intent))) {
		return false;
	}
	return executeTrade(teams);
};

const DEFAULT_NUM_TEAMS = 30;

// If aiTradesFactor is not an integer, use the fractional part as a probability. Like for 3.5, 50% of the times it will be 3, and 50% will be 4.
// Also scale so there are fewer trade attempts if there are fewer teams.
const countAttempts = () => {
	let float = g.get("aiTradesFactor");
	if (g.get("numActiveTeams") < DEFAULT_NUM_TEAMS) {
		float *= g.get("numActiveTeams") / DEFAULT_NUM_TEAMS;
	}
	const remainder = float % 1;
	return (
		Math.floor(float) + (remainder > 0 && Math.random() < remainder ? 1 : 0)
	);
};

const betweenAiTeams = async () => {
	if (g.get("forceHistoricalRosters")) {
		return false;
	}

	const numAttempts = countAttempts();
	if (numAttempts > 0) {
		// This runs every day when simulating games, so it needs to be fast
		const valueChangeCalculator = new ValueChangeCalculator({ quick: true });

		for (let i = 0; i < numAttempts; i++) {
			const tradeTids = await attempt(valueChangeCalculator);
			if (tradeTids) {
				// Don't need to recompute draft pick value
				valueChangeCalculator.invalidateCache({ teams: tradeTids });
			}
		}
	}
};

export default betweenAiTeams;
