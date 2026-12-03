import { useMemo } from "react";
import { PHASE } from "../../common/constants.ts";
import type { PredictionSettings } from "@fne/football";
import { useLocal } from "../util/local.ts";

// Game lines read the same league settings everywhere, so every page that shows one asks here
export const usePredictionSettings = (): PredictionSettings => {
	const { homeCourtAdvantage, neutralSite, numPeriods, quarterLength, phase } =
		useLocal([
			"homeCourtAdvantage",
			"neutralSite",
			"numPeriods",
			"quarterLength",
			"phase",
		]);
	const inPlayoffs = phase === PHASE.PLAYOFFS;
	return useMemo(
		() => ({
			homeCourtAdvantage,
			neutralSite,
			numPeriods,
			quarterLength,
			inPlayoffs,
		}),
		[homeCourtAdvantage, neutralSite, numPeriods, quarterLength, inPlayoffs],
	);
};
