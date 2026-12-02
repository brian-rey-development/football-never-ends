import { clamp } from "@fne/kernel";
import { REGULATION_SECONDS } from "./winFeatures.ts";

const SECONDS_PER_MINUTE = 60;

export type PeriodClock = {
	period: number;
	clockSeconds: number;
	numPeriods: number;
	quarterLengthMinutes: number;
};

// Maps a league with any period length onto a 3600 second NFL game by the share of regulation still to play. Overtime has no share of regulation left, so it is 0
export const nflSecondsLeft = ({
	period,
	clockSeconds,
	numPeriods,
	quarterLengthMinutes,
}: PeriodClock): number => {
	if (period > numPeriods) {
		return 0;
	}
	const periodSeconds = quarterLengthMinutes * SECONDS_PER_MINUTE;
	const left =
		(numPeriods - period) * periodSeconds +
		clamp(clockSeconds, 0, periodSeconds);
	return (left / (numPeriods * periodSeconds)) * REGULATION_SECONDS;
};
