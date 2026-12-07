import type { View } from "@fne/contract";
import type { DetailPair } from "@fne/ui";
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

const capFact = (rules: CapRules): DetailPair =>
	rules.salaryCapType === "none"
		? {
				label: copy.leagueFinances.tiles.salaryCap,
				value: copy.leagueFinances.tiles.none,
			}
		: {
				label: copy.leagueFinances.tiles.salaryCap,
				value: money(millions(rules.salaryCap)),
				tip: capNote(rules.salaryCapType),
			};

const taxFact = (rules: CapRules): DetailPair =>
	rules.salaryCapType === "hard" || rules.luxuryTax === 0
		? {
				label: copy.leagueFinances.tiles.luxuryTax,
				value: copy.leagueFinances.tiles.none,
			}
		: {
				label: copy.leagueFinances.tiles.luxuryTax,
				value: money(millions(rules.luxuryPayroll)),
				tip: fill(copy.leagueFinances.tiles.luxuryNote, {
					rate: rules.luxuryTax,
				}),
			};

const payrollRank = (teams: FinanceTeam[], t: FinanceTeam) =>
	teams.filter(
		(other) =>
			other.seasonAttrs.payrollOrSalaryPaid > t.seasonAttrs.payrollOrSalaryPaid,
	).length + 1;

const userFacts = (
	teams: FinanceTeam[],
	userTid: number,
	rules: CapRules,
): DetailPair[] => {
	const t = teams.find((team) => team.tid === userTid);
	if (!t) {
		return [];
	}
	const payroll: DetailPair = {
		label: copy.leagueFinances.tiles.yourPayroll,
		value: fill(copy.leagueFinances.tiles.payrollRank, {
			payroll: money(t.seasonAttrs.payrollOrSalaryPaid),
			rank: helpers.ordinal(payrollRank(teams, t)),
			count: teams.length,
		}),
	};
	return rules.salaryCapType === "none"
		? [payroll]
		: [
				payroll,
				{
					label: copy.terms.capSpace.label,
					value: money(capSpace(t, rules)),
				},
			];
};

// The league's rules first, since they set what every row below is measured against, then where the user's payroll sits
export const factsOf = (
	teams: FinanceTeam[],
	userTid: number,
	rules: CapRules,
): DetailPair[] => [
	capFact(rules),
	{
		label: copy.terms.minimumPayroll.label,
		value: money(millions(rules.minPayroll)),
		tip: copy.leagueFinances.tiles.minimumNote,
	},
	taxFact(rules),
	...userFacts(teams, userTid, rules),
];

export const mean = (
	teams: readonly FinanceTeam[],
	pick: (t: FinanceTeam) => number,
) => teams.reduce((sum, t) => sum + pick(t), 0) / (teams.length || 1);
