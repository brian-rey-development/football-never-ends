import { getActualPlayThroughInjuries } from "../../game/playThroughInjuries.ts";
import ovr from "../ovr.ts";
import type { OvrByDay } from "./types.ts";

export const getOvrOnDay = ({ changes, ovr }: OvrByDay, day: number) => {
	let ovrOnDay = ovr;
	for (const change of changes) {
		if (change.day > day) {
			break;
		}
		ovrOnDay = change.ovr;
	}
	return ovrOnDay;
};

type StrengthOptions = {
	numDaysInFuture: number;
	playoffs: boolean;
	t: Parameters<typeof getActualPlayThroughInjuries>[0];
};

export const getTeamStrength = (
	players: Parameters<typeof ovr>[0],
	{ numDaysInFuture, playoffs, t }: StrengthOptions,
) => {
	return ovr(players, {
		accountForInjuredPlayers: {
			numDaysInFuture,
			playThroughInjuries: getActualPlayThroughInjuries(t),
		},
		playoffs,
	});
};

// Days when a player heals or gets closer to healing while playing through the injury
const getInjuryChangeDays = (
	players: Parameters<typeof getTeamStrength>[0],
	playThroughInjuries: number,
) => {
	const changeDays = new Set<number>();
	for (const p of players) {
		const { gamesRemaining } = p.injury;
		for (
			let day = gamesRemaining - playThroughInjuries;
			day <= gamesRemaining;
			day++
		) {
			if (day > 0) {
				changeDays.add(day);
			}
		}
	}
	return [...changeDays].sort((a, b) => a - b);
};

// A team's ovr only changes on the days when an injured player heals or gets closer to healing while playing through the injury, so it is only computed on those days
export const getOvrsByDay = (
	players: Parameters<typeof getTeamStrength>[0],
	{ playoffs, t }: Pick<StrengthOptions, "playoffs" | "t">,
): OvrByDay => {
	const playThroughInjuries = getActualPlayThroughInjuries(t)[playoffs ? 1 : 0];
	const getOvr = (numDaysInFuture: number) =>
		getTeamStrength(players, { numDaysInFuture, playoffs, t });
	return {
		changes: getInjuryChangeDays(players, playThroughInjuries).map((day) => ({
			day,
			ovr: getOvr(day),
		})),
		ovr: getOvr(0),
	};
};
