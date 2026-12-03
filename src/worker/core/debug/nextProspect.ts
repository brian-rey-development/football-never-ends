import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { assertDefined } from "../../../common/utils.ts";
import genPlayersWithoutSaving from "../draft/genPlayersWithoutSaving.ts";

const PROSPECT_DRAFT_YEAR = 2019;

export const nextProspect = async (queue: PlayerWithoutKey[]) => {
	if (queue.length === 0) {
		queue.push(...(await genPlayersWithoutSaving(PROSPECT_DRAFT_YEAR, [])));
	}

	const p = queue.pop();
	assertDefined(p);
	return p;
};

export const logProgress = (i: number, numPlayers: number) => {
	// Log every 5%
	if (i % Math.round(numPlayers / 20) === 0) {
		console.log(`${Math.round((100 * i) / numPlayers)}%`);
	}
};

export const ratingNumber = (ratings: object, key: string) => {
	const value: unknown = Reflect.get(ratings, key);
	return typeof value === "number" ? value : Number.NaN;
};
