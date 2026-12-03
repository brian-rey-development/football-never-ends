import { clamp, last } from "@fne/kernel";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import type { FlatContractInfo } from "../../../../common/types/contract.ts";
import type { Player } from "../../../../common/types/player.ts";
import { POSITION_GROUP, type TeamTraits } from "../../executive/index.ts";
import { getContractForValuation, getContractValue } from "./contractValue.ts";
import { getRiskDiscount } from "./riskAversion.ts";
import { zscore } from "./tradeValue.ts";
import type { Asset, PlayerAssetInputs } from "./types.ts";

// Every player is valued by the team doing the valuing, so a team knows its own players well and the other side's players less well
const getFudgeFactor = (tid: number, tradingPartnerTid?: number) => {
	// 2.5% bonus for easy, 2.5% penalty for hard, 10% penalty for insane
	const difficultyFudgeFactor = clamp(
		1 + 0.1 * g.get("difficulty"),
		0,
		Infinity,
	);

	// Fudge factor for AI overvaluing its own players
	const ownPlayerBonus =
		tid !== g.get("userTid") && tradingPartnerTid !== g.get("userTid")
			? 1.05
			: 1;
	return ownPlayerBonus * difficultyFudgeFactor;
};

const getTraitFlags = (
	p: Player,
	teamTraits: TeamTraits | undefined,
	outgoing: boolean,
) => ({
	positionGroup: teamTraits ? POSITION_GROUP[last(p.ratings).pos] : undefined,
	draftedByGm: outgoing && teamTraits?.draftedByGm(p.draft) === true,
});

const getPlayerTiming = (p: Player, contract: FlatContractInfo) => ({
	age: g.get("season") - p.born.year,
	justDrafted: helpers.justDrafted(
		{ draft: p.draft, contract },
		g.get("phase"),
		g.get("season"),
	),
});

const toPlayerAsset = (
	p: Player,
	value: number,
	contractValue: number,
	teamTraits: TeamTraits | undefined,
	outgoing: boolean,
) => {
	const contract = getContractForValuation(p);
	return {
		type: "player" as const,
		value,
		contractValue: getContractValue(contract, contractValue),
		injury: p.injury,
		...getPlayerTiming(p, contract),
		...getTraitFlags(p, teamTraits, outgoing),
	};
};

const getRemovedPlayers = async (inputs: PlayerAssetInputs) => {
	const { perceive, tid, teamTraits } = inputs;
	const fudgeFactor = getFudgeFactor(tid, inputs.tradingPartnerTid);
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	return players
		.filter((p) => inputs.pidsRemove.includes(p.pid))
		.map((p) => {
			const value = zscore(perceive(tid, p).value);

			// Only apply fudge factor to positive assets
			const fudgedValue = value > 0 ? value * fudgeFactor : value;
			return toPlayerAsset(p, fudgedValue, value, teamTraits, true);
		});
};

const getAddedValue = (p: Player, inputs: PlayerAssetInputs) => {
	const { perceive, riskAversion, tid } = inputs;
	const discount =
		riskAversion > 0
			? getRiskDiscount(perceive.ovrSd(tid, p), riskAversion)
			: 0;
	return zscore(perceive(tid, p).value) - discount;
};

const getAddedPlayers = async (inputs: PlayerAssetInputs) => {
	const assets: Asset[] = [];
	for (const pid of inputs.pidsAdd) {
		const p = await idb.cache.players.get(pid);
		if (p) {
			const value = getAddedValue(p, inputs);
			assets.push(toPlayerAsset(p, value, value, inputs.teamTraits, false));
		}
	}
	return assets;
};

export const getPlayers = async ({
	add,
	remove,
	...inputs
}: PlayerAssetInputs & { add: Asset[]; remove: Asset[] }) => {
	remove.push(...(await getRemovedPlayers(inputs)));
	add.push(...(await getAddedPlayers(inputs)));
};
