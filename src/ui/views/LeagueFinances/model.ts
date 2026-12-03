import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

export type FinancesView = View<"leagueFinances">;
export type FinanceTeam = FinancesView["teams"][number];

export type CapRules = {
	salaryCap: number;
	salaryCapType: "hard" | "soft" | "none";
	minPayroll: number;
	luxuryPayroll: number;
	luxuryTax: number;
};

export const EXPENSES = [
	{ key: "coaching", label: copy.teamFinances.budget.labels.coaching },
	{ key: "health", label: copy.teamFinances.budget.labels.health },
	{ key: "facilities", label: copy.teamFinances.budget.labels.facilities },
	{ key: "scouting", label: copy.teamFinances.budget.labels.scouting },
] as const;

const THOUSANDS = 1000;

// Payroll and the money columns are stored in millions, the cap rules in thousands
const millions = (thousands: number) => thousands / THOUSANDS;

export const money = (amount: number) => helpers.formatCurrency(amount, "M");

export const capSpace = (t: FinanceTeam, rules: CapRules) =>
	millions(rules.salaryCap) - t.seasonAttrs.payrollOrSalaryPaid;

export const teamName = (t: FinanceTeam) =>
	`${t.seasonAttrs.region} ${t.seasonAttrs.name}`;

const capNote = (type: CapRules["salaryCapType"]) =>
	type === "hard"
		? copy.leagueFinances.tiles.hardNote
		: copy.leagueFinances.tiles.softNote;

const capItem = (rules: CapRules): StatItem =>
	rules.salaryCapType === "none"
		? {
				label: copy.leagueFinances.tiles.salaryCap,
				value: copy.leagueFinances.tiles.none,
			}
		: {
				label: copy.leagueFinances.tiles.salaryCap,
				value: money(millions(rules.salaryCap)),
				note: capNote(rules.salaryCapType),
			};

const taxItem = (rules: CapRules): StatItem =>
	rules.salaryCapType === "hard" || rules.luxuryTax === 0
		? {
				label: copy.leagueFinances.tiles.luxuryTax,
				value: copy.leagueFinances.tiles.none,
			}
		: {
				label: copy.leagueFinances.tiles.luxuryTax,
				value: money(millions(rules.luxuryPayroll)),
				note: fill(copy.leagueFinances.tiles.luxuryNote, {
					rate: rules.luxuryTax,
				}),
			};

const userItem = (
	teams: FinanceTeam[],
	userTid: number,
	rules: CapRules,
): StatItem | undefined => {
	const t = teams.find((team) => team.tid === userTid);
	if (!t) {
		return undefined;
	}
	const space = capSpace(t, rules);
	return {
		label: copy.leagueFinances.tiles.yourPayroll,
		value: money(t.seasonAttrs.payrollOrSalaryPaid),
		note:
			rules.salaryCapType === "none"
				? undefined
				: space >= 0
					? fill(copy.leagueFinances.tiles.underCap, { amount: money(space) })
					: fill(copy.leagueFinances.tiles.overCap, { amount: money(-space) }),
	};
};

export const summaryItems = (
	teams: FinanceTeam[],
	userTid: number,
	rules: CapRules,
): StatItem[] =>
	[
		capItem(rules),
		{
			label: copy.terms.minimumPayroll.label,
			value: money(millions(rules.minPayroll)),
			note: copy.leagueFinances.tiles.minimumNote,
		},
		taxItem(rules),
		userItem(teams, userTid, rules),
	].filter((item): item is StatItem => item !== undefined);
