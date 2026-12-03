import { signed } from "@fne/kernel";
import { levelToEffect } from "@fne/football";
import { getUnscoutedInterval } from "@fne/football/scouting";
import {
	coachingEffect,
	facilitiesEffectAttendance,
	facilitiesEffectMood,
	healthEffect,
} from "../../../common/budgetLevels.ts";
import { copy } from "../../copy.ts";
import { getReportsPerWeek } from "../../../common/scoutingReports.ts";

export type BudgetKey = "scouting" | "coaching" | "health" | "facilities";

export type EffectTone = "better" | "worse" | undefined;

export type EffectLine = { value: string; text: string; tone: EffectTone };

const PCT = 100;
const NEUTRAL = 0.05;

const EFFECT_DIGITS = 2;

const signedEffect = (effect: number) =>
	signed(effect, EFFECT_DIGITS, { trim: true });

// Spending above the neutral level helps and below it hurts, whichever way each effect's number points
export const toneOf = (level: number): EffectTone => {
	const effect = levelToEffect(level);
	return effect > NEUTRAL ? "better" : effect < -NEUTRAL ? "worse" : undefined;
};

const scouting = (level: number): EffectLine[] => [
	{
		value: String(getReportsPerWeek(level)),
		text: copy.teamFinances.effects.scouting.reports,
		tone: toneOf(level),
	},
	{
		value: `±${Math.round(getUnscoutedInterval(level))}`,
		text: copy.teamFinances.effects.scouting.unscouted,
		tone: toneOf(level),
	},
];

const coaching = (level: number): EffectLine[] => {
	const effect = coachingEffect(level);
	return effect === 0
		? [
				{
					value: copy.teamFinances.effects.normal,
					text: copy.teamFinances.effects.progression,
					tone: undefined,
				},
			]
		: [
				{
					value: `${signedEffect(PCT * effect)}%`,
					text: copy.teamFinances.effects.positiveProgression,
					tone: toneOf(level),
				},
				{
					value: `${signedEffect(-PCT * effect)}%`,
					text: copy.teamFinances.effects.negativeProgression,
					tone: toneOf(level),
				},
			];
};

const health = (level: number): EffectLine[] => {
	const effect = healthEffect(level);
	return [
		effect === 0
			? {
					value: copy.teamFinances.effects.normal,
					text: copy.teamFinances.effects.injuryLength,
					tone: undefined,
				}
			: {
					value: `${signedEffect(PCT * effect)}%`,
					text: copy.teamFinances.effects.injuryLength,
					tone: toneOf(level),
				},
	];
};

const facilities = (level: number): EffectLine[] => [
	{
		value: signedEffect(facilitiesEffectMood(level)),
		text: copy.teamFinances.effects.playerMood,
		tone: toneOf(level),
	},
	{
		value: `${signedEffect(PCT * facilitiesEffectAttendance(level))}%`,
		text: copy.teamFinances.effects.ticketDemand,
		tone: toneOf(level),
	},
];

export const EFFECTS: Record<BudgetKey, (level: number) => EffectLine[]> = {
	scouting,
	coaching,
	health,
	facilities,
};

export const BUDGET_KEYS: BudgetKey[] = [
	"scouting",
	"coaching",
	"health",
	"facilities",
];

export const BUDGET_LABEL: Record<BudgetKey, string> =
	copy.teamFinances.budget.labels;

export const formatTicketPrice = (price: number) =>
	!Number.isInteger(price) && Number.isInteger(price * 10)
		? price.toFixed(2)
		: String(price);

// One more than the number of teams charging more, so the most expensive ticket is first
export const ticketRank = (price: number, others: number[]) => {
	const index = others.findIndex((other) => other < price);
	return index < 0 ? others.length + 1 : index + 1;
};
