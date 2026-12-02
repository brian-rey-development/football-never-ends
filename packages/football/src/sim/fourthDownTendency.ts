import { hash32, uint32ToOpenUnit } from "@fne/kernel";
import {
	TEAM_GO_TENDENCY_PERSISTENCE,
	TEAM_GO_TENDENCY_RESIDUAL_SD,
} from "../generated/fourthDownRates.ts";

const LOOKBACK_SEASONS = 24;

export const TENDENCY_SD = TEAM_GO_TENDENCY_RESIDUAL_SD;

type TeamSeasonKey = { lid: number; tid: number; season: number };

const unit = (values: readonly number[]) => uint32ToOpenUnit(hash32(values));

const freshDraw = ({ lid, tid, season }: TeamSeasonKey) => {
	const radius = Math.sqrt(-2 * Math.log(unit([lid, tid, season, 0])));
	return radius * Math.cos(2 * Math.PI * unit([lid, tid, season, 1]));
};

const computeTendency = (key: TeamSeasonKey) => {
	const rho = TEAM_GO_TENDENCY_PERSISTENCE;
	const fresh = Math.sqrt(1 - rho ** 2);
	let walk = freshDraw({ ...key, season: key.season - LOOKBACK_SEASONS });
	for (let back = LOOKBACK_SEASONS - 1; back >= 0; back -= 1) {
		walk =
			rho * walk + fresh * freshDraw({ ...key, season: key.season - back });
	}
	return walk * TENDENCY_SD;
};

const cache = new Map<string, number>();

export const teamGoTendency = (key: TeamSeasonKey) => {
	const cacheKey = `${key.lid}/${key.tid}/${key.season}`;
	const cached = cache.get(cacheKey);
	if (cached !== undefined) {
		return cached;
	}
	const value = computeTendency(key);
	cache.set(cacheKey, value);
	return value;
};
