import { idb } from "../../db/idb.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { Player } from "../../../common/types/player.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import isUntradable from "./isUntradable.ts";
import { lockedAiFirsts } from "./pickStock.ts";
import helpers from "../../util/helpers.ts";
import { COMPOSITE_WEIGHTS } from "@fne/football";
import { last } from "@fne/kernel";
import type { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import type { Perception } from "../player/teamPerception.ts";
import { compositeRating } from "@fne/football";

export type LookingFor = {
	positions: Set<string>;
	skills: Set<string>;
	draftPicks: boolean;
	prospects: boolean;
	bestCurrentPlayers: boolean;
};

type AssetBase = {
	tid: number;
	dv: number;

	// score is only used when applying some sort override that is not dv, with some lookingFor settings
	score: number;
};
type AssetPlayer = AssetBase & {
	type: "player";
	p: Player;
};
type AssetPick = AssetBase & {
	type: "draftPick";
	dp: DraftPick;
};
type Asset = AssetPlayer | AssetPick;

const sortsByScore = (lookingFor: LookingFor) =>
	lookingFor.skills.size > 0 ||
	lookingFor.bestCurrentPlayers ||
	lookingFor.prospects;

type CompositeRatings = Parameters<typeof compositeRating>[0];

const skillScore = (ratings: CompositeRatings, skill: string) =>
	compositeRating(
		ratings,
		COMPOSITE_WEIGHTS[skill]!.ratings,
		COMPOSITE_WEIGHTS[skill]!.weights,
	);

// Asset score for players starts at 0 and draft picks starts at 0, so multiplying by value will keep all players above draft picks, and also handle adjusting based on skills-adjusted score
const scorePlayerAsset = (
	asset: AssetPlayer,
	perception: Perception,
	lookingFor: LookingFor,
) => {
	if (lookingFor.skills.size > 0) {
		const ratings = { ...last(asset.p.ratings), ...perception.ratings };
		for (const skill of lookingFor.skills) {
			asset.score += skillScore(ratings, skill);
		}
	}

	if (lookingFor.bestCurrentPlayers) {
		asset.score *= perception.valueNoPot;
	} else if (lookingFor.prospects) {
		asset.score += (perception.pot - perception.ovr) / 20;
	}
};

// Scores assets by what the AI team is looking for, from the AI team's point of view, so players it does not own are judged on its own estimate of their ratings. Returns whether the scores should be used for sorting.
const scoreLookingFor = async (
	assets: Asset[],
	lookingFor: LookingFor | undefined,
	tid: number,
	calculator: ValueChangeCalculator,
) => {
	if (!lookingFor || !sortsByScore(lookingFor)) {
		return false;
	}

	for (const asset of assets) {
		if (asset.type === "player") {
			const perception = await calculator.getPerception(tid, asset.p);
			scorePlayerAsset(asset, perception, lookingFor);
		}
	}
	return true;
};

type TradeTeam = TradeTeams[number];

const isTradablePlayer = (team: TradeTeam, p: Player) =>
	!team.pids.includes(p.pid) &&
	!team.pidsExcluded.includes(p.pid) &&
	!isUntradable(p).untradable;

const isAvailableDraftPick = (
	team: TradeTeam,
	dp: DraftPick,
	lockedDpids: ReadonlySet<number>,
) =>
	!team.dpids.includes(dp.dpid) &&
	!team.dpidsExcluded.includes(dp.dpid) &&
	!lockedDpids.has(dp.dpid);

const collectPlayerAssets = async (
	team: TradeTeam,
	positions?: Set<string>,
): Promise<AssetPlayer[]> => {
	const players = await idb.cache.players.indexGetAll("playersByTid", team.tid);
	return players
		.filter(
			(p) =>
				isTradablePlayer(team, p) &&
				(!positions || positions.has(last(p.ratings).pos)),
		)
		.map((p) => ({ type: "player", dv: 0, score: 1, tid: team.tid, p }));
};

const collectPickAssets = async (
	team: TradeTeam,
	lockedDpids: ReadonlySet<number>,
): Promise<AssetPick[]> => {
	const draftPicks = await idb.cache.draftPicks.indexGetAll(
		"draftPicksByTid",
		team.tid,
	);
	return draftPicks
		.filter((dp) => isAvailableDraftPick(team, dp, lockedDpids))
		.map((dp) => ({ type: "draftPick", dv: 0, score: 0, tid: team.tid, dp }));
};

// With specific positions wanted, only players of the other team are candidates
const collectCandidateAssets = async (
	state: LoopState,
	positions: Set<string> | undefined,
) => {
	const { prevTeams: teams, holdUserConstant: hold, locked } = state;
	const userPlayers = hold ? [] : await collectPlayerAssets(teams[0]);
	const otherPlayers = await collectPlayerAssets(teams[1], positions);
	if (positions) {
		return [...userPlayers, ...otherPlayers];
	}

	const userPicks = hold ? [] : await collectPickAssets(teams[0], locked);
	const otherPicks = await collectPickAssets(teams[1], locked);
	return [...userPlayers, ...otherPlayers, ...userPicks, ...otherPicks];
};

const assetKey = (asset: Asset) =>
	asset.type === "player"
		? ({ key: "pids", id: asset.p.pid } as const)
		: ({ key: "dpids", id: asset.dp.dpid } as const);

const pushAsset = (teams: TradeTeams, asset: Asset) => {
	const { key, id } = assetKey(asset);
	const side = asset.tid === teams[0].tid ? teams[0] : teams[1];
	side[key].push(id);
};

const copyAssetIds = (team: TradeTeam): TradeTeam => ({
	...team,
	pids: team.pids.slice(),
	dpids: team.dpids.slice(),
});

// Calculate the value for each asset added to the trade, for use in forward selection
const evaluateAssetDvs = async (
	assets: Asset[],
	teams: TradeTeams,
	valueChangeCalculator: ValueChangeCalculator,
) => {
	for (const asset of assets) {
		const withAsset: TradeTeams = [
			copyAssetIds(teams[0]),
			copyAssetIds(teams[1]),
		];
		pushAsset(withAsset, asset);
		asset.dv = await evaluateTeamsDv(valueChangeCalculator, withAsset);
	}
};

// Here we are trying to find a single asset for the AI to give up (or a negative asset from the user) while still having the trade be favorable to them. So we are discarding assets that are too good to give up. If there is no asset remaining (dv is negative for all assets) then just give up.
// prevDv condition is basically just for the trading block with lookingFor - we want to make sure the assets we're picking actually move things in the correct direction, which is generally starting with a positive dv and moving down towards 0. Maybe would make sense to put a similar condition for negative dv, but idk if it's needed.
// In the opposite direction, make sure this asset actually moves us that way
const filterAssetsByDv = (assets: Asset[], prevDv: number) =>
	prevDv > 0
		? assets.filter((asset) => asset.dv > 0 && asset.dv < prevDv)
		: assets.filter((asset) => asset.dv > prevDv);

// This is the default code path, unless lookingFor something!
// If prevDv>0, then we're looking for the best asset that keeps dv above 0, which is just the lowest value of dv in this array because above we already filtered out the ones that move this trade negative.
// High dv means the trade is highly favorable to the AI, so this is sorting from the best asset (lowest dv) to the worst asset (high dv). AI wants to give up the most possible (best asset) while still minimizing dv (so the trade is favorable to them, but at least semi-close to favorable for the other team too).
// Otherwise, we're looking to go from negative dv to positive dv. This could be all in one shot (pick the lowest positive dv) or it could require multiple assets (pick the highest negative dv, and then next iteration maybe it can get to positive dv).
const sortAssetsByDv = (assets: Asset[], prevDv: number) => {
	if (prevDv > 0) {
		return assets.sort((a, b) => a.dv - b.dv);
	}

	const positiveDv = assets.filter((asset) => asset.dv > 0);
	const negativeDv = assets.filter((asset) => !(asset.dv > 0));
	positiveDv.sort((a, b) => a.dv - b.dv);
	negativeDv.sort((a, b) => b.dv - a.dv);
	return [...positiveDv, ...negativeDv];
};

// Sort the assets such that the best assets are listed first. Why best and not worst? Because we already got rid of assets that are so good they would make the trade negative value for the AI. So the AI wants to offer the best asset of its remaining assets, otherwise the trade will remain too unbalanced.
const sortCandidates = async (assets: Asset[], state: LoopState) => {
	const { valueChangeCalculator, lookingFor } = state;
	const tid = state.prevTeams[1].tid;
	if (await scoreLookingFor(assets, lookingFor, tid, valueChangeCalculator)) {
		return assets.sort((a, b) => b.score - a.score);
	}
	return sortAssetsByDv(assets, state.prevDv);
};

const wantsPlayerBeforeDraftPicks = (lookingFor: LookingFor) =>
	lookingFor.draftPicks && sortsByScore(lookingFor);

// If we're looking for draft picks (and we're done looking for 1 player for a specific position or 1 player with some other sort, if necessary), add draft picks first before players. If there are no draft picks that the AI team is willing to give up, then asset will be undefined and it will try to find a player below.
const findPreferredDraftPick = (
	assets: Asset[],
	lookingFor: LookingFor | undefined,
	firstTry: boolean,
	lookingForSpecificPositions: Set<string> | undefined,
) => {
	if (
		!lookingFor?.draftPicks ||
		lookingForSpecificPositions ||
		(firstTry && wantsPlayerBeforeDraftPicks(lookingFor))
	) {
		return undefined;
	}
	return assets.find((asset) => asset.type === "draftPick");
};

const addAssetToTeams = (teams: TradeTeams, asset: Asset) => {
	const newTeams = helpers.deepCopy(teams);
	pushAsset(newTeams, asset);
	return newTeams;
};

// If lookingFor is set, make sure first asset added is from one of the requested positions only. Other sports, pass right through
const getSpecificPositions = (
	firstTry: boolean,
	lookingFor: LookingFor | undefined,
) =>
	firstTry && lookingFor && lookingFor.positions.size > 0
		? lookingFor.positions
		: undefined;

const rankAssets = async (assets: Asset[], state: LoopState) => {
	await evaluateAssetDvs(assets, state.prevTeams, state.valueChangeCalculator);

	const candidates = filterAssetsByDv(assets, state.prevDv);
	return candidates.length === 0
		? candidates
		: sortCandidates(candidates, state);
};

// Find the asset that will push the trade value the smallest amount above 0 (i.e. the best asset the AI is willing to give up without making the trade unfavorable to them), or fall back to just adding the worst asset if no single asset is good enough
// Add either the highest value asset or the lowest value one that makes the trade good for the AI team.
const tryAddAsset = async (state: LoopState) => {
	const { prevTeams, lookingFor } = state;
	const firstTry = state.added === 0;
	const positions = getSpecificPositions(firstTry, lookingFor);
	// If there are no more to try, stop
	const assets = await collectCandidateAssets(state, positions);
	const ranked = assets.length > 0 ? await rankAssets(assets, state) : [];
	const [best] = ranked;
	if (!best) {
		return undefined;
	}

	const draftPick = findPreferredDraftPick(
		ranked,
		lookingFor,
		firstTry,
		positions,
	);
	return addAssetToTeams(prevTeams, draftPick ?? best);
};

const stopWithoutImprovement = async (
	state: LoopState,
): Promise<StopResult> => {
	const { prevTeams, valueChangeCalculator } = state;
	const dv = await evaluateTeamsDv(valueChangeCalculator, prevTeams);
	return { stop: true, result: dv > 0 ? prevTeams : undefined };
};

const runLoopStep = async (
	state: LoopState,
): Promise<StopResult | undefined> => {
	// Add assets until this trade is just barely good enough for the AI. No new teams means no improvement to offer was found
	const newTeams = await tryAddAsset(state);
	if (!newTeams) {
		return stopWithoutImprovement(state);
	}

	state.added += 1;
	const dv = await evaluateTeamsDv(state.valueChangeCalculator, newTeams);
	const stop = await checkStopAfterAdd(state, newTeams, dv);
	if (stop) {
		return stop;
	}

	state.prevTeams = newTeams;
	state.prevDv = dv;
	return undefined;
};

const evaluateTeamsDv = (
	valueChangeCalculator: ValueChangeCalculator,
	teams: TradeTeams,
) =>
	valueChangeCalculator.evaluate({
		tid: teams[1].tid,
		pidsAdd: teams[0].pids,
		pidsRemove: teams[1].pids,
		dpidsAdd: teams[0].dpids,
		dpidsRemove: teams[1].dpids,
		tradingPartnerTid: teams[0].tid,
	});

type LoopState = {
	holdUserConstant: boolean;
	maxAssetsToAdd: number;
	valueChangeCalculator: ValueChangeCalculator;
	lookingFor: LookingFor | undefined;
	locked: ReadonlySet<number>;
	initialSign: -1 | 1;
	prevTeams: TradeTeams;
	prevDv: number;
	added: number;
};

type StopResult = { stop: true; result: TradeTeams | undefined };

const stopWith = (result: TradeTeams | undefined): StopResult => ({
	stop: true,
	result,
});

// Run another round of makeItWork in the opposite direction, which will make the end result of this stable (clicking the "What would make this deal work?" button won't do anything)
const stabilize = async (
	state: LoopState,
	newTeams: TradeTeams,
): Promise<StopResult> => {
	const newMaxAssetsToAdd = state.maxAssetsToAdd - state.added;
	if (newMaxAssetsToAdd <= 0) {
		return stopWith(newTeams);
	}
	return stopWith(
		await makeItWork(newTeams, {
			holdUserConstant: state.holdUserConstant,
			maxAssetsToAdd: newMaxAssetsToAdd,
			valueChangeCalculator: state.valueChangeCalculator,
			lockedDpids: state.locked,
		}),
	);
};

// Stop when adding assets moved the trade in the wrong direction. When looking for a trade that the AI will accept (initialSign -1), stop once it does. Otherwise look for the closest to dv=0 that the AI will accept.
const checkStopAfterAdd = async (
	state: LoopState,
	newTeams: TradeTeams,
	dv: number,
): Promise<StopResult | undefined> => {
	const { prevDv, prevTeams, initialSign } = state;
	if (Math.sign(prevDv - dv) !== initialSign) {
		return stopWith(prevDv > 0 ? prevTeams : undefined);
	}
	if (initialSign === -1 && dv > 0) {
		return await stabilize(state, newTeams);
	}
	if (initialSign === 1 && dv < 0 && prevDv > 0) {
		return stopWith(prevTeams);
	}
	if (state.added >= state.maxAssetsToAdd) {
		return stopWith(dv > 0 ? newTeams : undefined);
	}
	return undefined;
};

type MakeItWorkOptions = {
	holdUserConstant: boolean;
	lookingFor?: LookingFor;
	maxAssetsToAdd?: number;
	valueChangeCalculator: ValueChangeCalculator;
	// Left out by callers. The second pass hands on what the first one loaded.
	lockedDpids?: ReadonlySet<number>;
};

const createLoopState = (
	teams: TradeTeams,
	options: MakeItWorkOptions,
	locked: ReadonlySet<number>,
	prevDv: number,
): LoopState => ({
	holdUserConstant: options.holdUserConstant,
	maxAssetsToAdd: options.maxAssetsToAdd ?? Infinity,
	valueChangeCalculator: options.valueChangeCalculator,
	lookingFor: options.lookingFor,
	locked,
	// Try to make trade better for user's team if prevDv > 0, otherwise try to make trade better for AI team
	initialSign: prevDv > 0 ? 1 : -1,
	prevTeams: teams,
	prevDv,
	added: 0,
});

/**
 * Make a trade work
 *
 * Have the AI add players/picks until they like the deal. Uses forward selection to try to find the first deal the AI likes.
 *
 * @memberOf core.trade
 * @param {Array.<Object>} teams Array of objects containing the assets for the two teams in the trade. The first object is for the user's team and the second is for the other team. Values in the objects are tid (team ID), pids (player IDs) and dpids (draft pick IDs).
 * @param {boolean} holdUserConstant If true, then players/picks will only be added from the other team. This is useful for the trading block feature.
 * @param {?Object} estValuesCached Estimated draft pick values from trade.getPickValues, or null. Only pass if you're going to call this repeatedly, then it'll be faster if you cache the values up front.
 * @return {Promise.<?Object>} If it works, resolves to a teams object (similar to first input) with the "made it work" trade info. Otherwise, resolves to undefined
 */
const makeItWork = async (
	teams: TradeTeams,
	options: MakeItWorkOptions,
): Promise<TradeTeams | undefined> => {
	const locked = options.lockedDpids ?? (await lockedAiFirsts(teams));
	const prevDv = await evaluateTeamsDv(options.valueChangeCalculator, teams);
	const state = createLoopState(teams, options, locked, prevDv);

	while (true) {
		const stop = await runLoopStep(state);
		if (stop) {
			return stop.result;
		}
	}
};

export default makeItWork;
