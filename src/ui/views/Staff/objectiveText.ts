import type { OwnerObjective } from "../../../common/executiveTypes.ts";
import type { View } from "@fne/contract";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

export type Objectives = NonNullable<View<"staff">["objectives"]>;

const THOUSANDS_PER_MILLION = 1000;

// Payroll is kept in thousands of dollars, profit in millions
export const payrollText = (thousands: number) =>
	helpers.formatCurrency(thousands / THOUSANDS_PER_MILLION, "M");

export const profitText = (millions: number) =>
	helpers.formatCurrency(millions, "M");

const isTitleGame = (o: OwnerObjective, data: Objectives) =>
	o.kind === "playoffRounds" &&
	o.target > 0 &&
	o.target === data.numPlayoffRounds - 1;

export const labelOf = (o: OwnerObjective): string => {
	switch (o.kind) {
		case "wins":
			return copy.staff.objectives.wins;
		case "playoffRounds":
			return copy.staff.objectives.playoffs;
		case "payroll":
			return copy.staff.objectives.payroll;
		case "profit":
			return copy.staff.objectives.profit;
		case "youngStarts":
			return copy.staff.objectives.youngStarts;
		case "keepPlayer":
			return copy.staff.objectives.keepPlayer;
	}
};

export const tipOf = (o: OwnerObjective) =>
	o.kind === "youngStarts" ? copy.staff.objectives.youngStartsTip : undefined;

const playoffAsk = (o: OwnerObjective, data: Objectives) => {
	if (o.kind !== "playoffRounds") {
		return "";
	}
	if (isTitleGame(o, data)) {
		return copy.staff.objectives.reachTitleGame;
	}
	if (o.target === 0) {
		return o.afterRebuild
			? copy.staff.objectives.makePlayoffsAfterRebuild
			: copy.staff.objectives.makePlayoffs;
	}
	return o.target === 1
		? copy.staff.objectives.winRound
		: fill(copy.staff.objectives.winRounds, { n: o.target });
};

// The figure the objective is measured by, the judged one once the season is over
export const valueOf = (o: OwnerObjective, data: Objectives) => {
	switch (o.kind) {
		case "wins":
			return o.actual ?? data.won;
		case "payroll":
			return o.actual ?? data.payroll;
		case "profit":
			return o.actual ?? data.profit;
		case "youngStarts":
			return o.actual ?? data.youngStarts;
		default:
			return undefined;
	}
};

const roundsResult = (o: OwnerObjective & { kind: "playoffRounds" }) => {
	if (o.actual === undefined) {
		return undefined;
	}
	if (o.actual < 0) {
		return copy.staff.objectives.playoffsMissed;
	}
	if (o.actual === 0) {
		return copy.staff.objectives.playoffsMade;
	}
	return o.actual === 1
		? copy.staff.objectives.roundWon
		: fill(copy.staff.objectives.roundsWon, { n: o.actual });
};

// What the objective asks, as a short phrase
export const targetText = (o: OwnerObjective, data: Objectives): string => {
	switch (o.kind) {
		case "wins":
		case "youngStarts":
			return fill(copy.staff.objectives.target, { target: o.target });
		case "payroll":
			return fill(copy.staff.objectives.ceiling, {
				amount: payrollText(o.target),
			});
		case "profit":
			return fill(copy.staff.objectives.floor, {
				amount: profitText(o.target),
			});
		case "keepPlayer":
			return fill(copy.staff.objectives.keepAsk, { name: o.name });
		case "playoffRounds":
			return playoffAsk(o, data);
	}
};

// Where the team stands against it, live during the season and final once judged
export const progressText = (o: OwnerObjective, data: Objectives): string => {
	switch (o.kind) {
		case "payroll":
			return payrollText(valueOf(o, data) ?? 0);
		case "profit":
			return profitText(valueOf(o, data) ?? 0);
		case "keepPlayer":
			return data.onTeam.includes(o.pid)
				? copy.staff.objectives.onTeam
				: copy.staff.objectives.gone;
		case "playoffRounds":
			return roundsResult(o) ?? "";
		default:
			return String(valueOf(o, data) ?? 0);
	}
};

export const statusOf = ({ met }: OwnerObjective) => {
	if (met === undefined) {
		return copy.staff.objectives.open;
	}
	return met ? copy.staff.objectives.met : copy.staff.objectives.missed;
};

export type Standing = "met" | "missed" | "onTrack" | "offTrack" | "open";

const gamesOf = (data: Objectives) => data.won + data.lost + data.tied;

// Where a count objective finishes at the team's current rate over the full schedule
export const paceOf = (o: OwnerObjective, data: Objectives) => {
	const games = gamesOf(data);
	if (o.met !== undefined || games === 0 || games >= data.numGames) {
		return undefined;
	}
	if (o.kind !== "wins" && o.kind !== "youngStarts") {
		return undefined;
	}
	return Math.round(((valueOf(o, data) ?? 0) / games) * data.numGames);
};

const liveStanding = (o: OwnerObjective, data: Objectives): Standing => {
	switch (o.kind) {
		case "payroll":
			return data.payroll <= o.target ? "onTrack" : "offTrack";
		case "keepPlayer":
			return data.onTeam.includes(o.pid) ? "onTrack" : "offTrack";
		case "wins":
		case "youngStarts": {
			const pace = paceOf(o, data);
			if (pace === undefined) {
				return "open";
			}
			return pace >= o.target ? "onTrack" : "offTrack";
		}
		default:
			return "open";
	}
};

// Judged objectives are met or missed; open ones are on or off track where the season so far can say
export const standingOf = (o: OwnerObjective, data: Objectives): Standing => {
	if (o.met !== undefined) {
		return o.met ? "met" : "missed";
	}
	return liveStanding(o, data);
};

// The ask without its label, since the row names the objective
export const askOf = (o: OwnerObjective, data: Objectives): string => {
	switch (o.kind) {
		case "payroll":
			return fill(copy.staff.objectives.atMost, {
				amount: payrollText(o.target),
			});
		case "profit":
			return fill(copy.staff.objectives.atLeast, {
				amount: profitText(o.target),
			});
		case "keepPlayer":
			return o.name;
		case "playoffRounds":
			return playoffAsk(o, data);
		default:
			return String(o.target);
	}
};

// How many objectives are met, or on track while the season is open
export const tallyOf = (data: Objectives) => {
	const standings = data.list.map((o) => standingOf(o, data));
	const judged = data.list.every((o) => o.met !== undefined);
	const good = standings.filter((s) => s === "met" || s === "onTrack").length;
	return { judged, good, count: data.list.length };
};
