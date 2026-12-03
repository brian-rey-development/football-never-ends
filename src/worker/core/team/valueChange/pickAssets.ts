import g from "../../../util/g.ts";
import { idb } from "../../../db/idb.ts";
import type { DraftPick } from "../../../../common/types/draft.ts";
import getRookieSalaries from "../../draft/getRookieSalaries.ts";
import { estimatePick, getRookieContractValue } from "./pickEstimate.ts";
import { getPickNumber } from "./pickProjection.ts";
import type { Asset, PickAsset, PickContext } from "./types.ts";

type PickAssetFields = {
	dp: DraftPick;
	season: number;
	estPick: number;
	value: number;
	contractValue: number;
};

const toPickAsset = ({
	dp,
	season,
	estPick,
	value,
	contractValue,
}: PickAssetFields): Asset => ({
	type: "pick",
	// Ensure there are no tied pick values
	value: value - estPick * 1e-10,
	contractValue,
	injury: { type: "Healthy", gamesRemaining: 0 },
	dp,
	// Would be better to store age in estValues, but oh well
	age: 20,
	draftPick: estPick,
	draftYear: season,
});

const getPickInfo = async (dp: DraftPick, context: PickContext) => {
	const { cache, rookieSalaries } = context;
	const season =
		dp.season === "fantasy" || dp.season === "expansion"
			? g.get("season")
			: dp.season;

	const pickNumber = await getPickNumber(cache, dp, season, context);
	const { estPick, value } = await estimatePick(cache, dp, pickNumber, season);
	const contractValue = getRookieContractValue(
		cache,
		season,
		estPick,
		rookieSalaries,
	);
	return toPickAsset({ dp, season, estPick, value, contractValue });
};

const getPickAssets = async (dpids: number[], context: PickContext) => {
	const assets: Asset[] = [];
	for (const dpid of dpids) {
		const dp = await idb.cache.draftPicks.get(dpid);
		if (dp) {
			assets.push(await getPickInfo(dp, context));
		}
	}
	return assets;
};

// More value for individual players in basketball, similar to EXPONENT
const SPORT_FACTOR = 2.5;

// If there are more than 2 picks in the trade, make them a bit more valuable to the AI
const inflatePicks = (
	picks: PickAsset[],
	divisor: (pick: PickAsset) => number,
) => {
	const numBeyond2 = picks.length - 2;
	if (numBeyond2 <= 0) {
		return;
	}
	for (const pick of picks) {
		if (pick.value > 0) {
			pick.value *= 1 + numBeyond2 / divisor(pick);
		}
	}
};

// Be wary about giving away too many 1st round draft picks!
const inflateGivenAwayPicks = (remove: Asset[]) => {
	const picks = remove.filter((asset) => asset.type === "pick");
	inflatePicks(
		picks.filter((pick) => pick.dp.round === 1),
		() => SPORT_FACTOR,
	);

	// Similar but less extreme for other picks
	inflatePicks(
		picks.filter((pick) => pick.dp.round !== 1),
		(pick) => SPORT_FACTOR * pick.dp.round,
	);
};

type PickInputs = Omit<PickContext, "rookieSalaries"> & {
	add: Asset[];
	remove: Asset[];
	dpidsAdd: number[];
	dpidsRemove: number[];
};

// For each draft pick, estimate its value based on the recent performance of the team
export const getPicks = async (inputs: PickInputs) => {
	const { add, remove, dpidsAdd, dpidsRemove, ...rest } = inputs;
	if (dpidsAdd.length === 0 && dpidsRemove.length === 0) {
		return;
	}

	const context: PickContext = {
		...rest,
		rookieSalaries: getRookieSalaries(),
	};
	add.push(...(await getPickAssets(dpidsAdd, context)));
	remove.push(...(await getPickAssets(dpidsRemove, context)));

	if (remove.length > 0) {
		inflateGivenAwayPicks(remove);
	}
};
