import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import getLuxuryTaxAmount from "./getLuxuryTaxAmount.ts";
import getMinPayrollAmount from "./getMinPayrollAmount.ts";
import getPayrolls from "../team/getPayrolls.ts";

const rosterLink = (tid: number) =>
	`<a href="${helpers.leagueUrl([
		"roster",
		`${g.get("teamInfoCache")[tid]?.abbrev}_${tid}`,
		g.get("season"),
	])}">${g.get("teamInfoCache")[tid]?.name}</a>`;

type TeamSeasons = Awaited<
	ReturnType<typeof idb.cache.teamSeasons.indexGetAll>
>;
type TeamSeason = TeamSeasons[number];

const getPayroll = (
	payrolls: Record<number, number | undefined>,
	tid: number,
) => {
	const payroll = payrolls[tid];
	if (payroll === undefined) {
		throw new Error(`No payroll found for team ${tid}`);
	}
	return payroll;
};

type FinanceEventType = "minPayroll" | "luxuryTax" | "luxuryTaxDist";

const formatMillions = (amount: number) =>
	helpers.formatCurrency(amount / 1000, "M");

const logFinanceEvent = (type: FinanceEventType, tid: number, text: string) => {
	logEvent({
		type,
		text,
		tids: [tid],
		showNotification: tid === g.get("userTid"),
		score: 10,
	});
};

const chargeMinPayroll = (
	teamSeason: TeamSeason,
	tid: number,
	minPayrollAmount: number,
) => {
	teamSeason.expenses.minTax = minPayrollAmount;
	teamSeason.cash -= minPayrollAmount;

	logFinanceEvent(
		"minPayroll",
		tid,
		`The ${rosterLink(tid)} paid a minimum payroll penalty of ${formatMillions(minPayrollAmount)} for having a payroll under ${formatMillions(g.get("minPayroll"))}.`,
	);
};

const chargeLuxuryTax = (
	teamSeason: TeamSeason,
	tid: number,
	luxuryTaxAmount: number,
) => {
	teamSeason.expenses.luxuryTax = luxuryTaxAmount;
	teamSeason.cash -= teamSeason.expenses.luxuryTax;

	logFinanceEvent(
		"luxuryTax",
		tid,
		`The ${rosterLink(tid)} paid a luxury tax of ${formatMillions(luxuryTaxAmount)} for having a payroll above ${formatMillions(g.get("luxuryPayroll"))}.`,
	);
};

const chargeTeamSeason = (teamSeason: TeamSeason, payroll: number) => {
	const tid = teamSeason.tid;

	// Store payroll
	teamSeason.payrollEndOfSeason = payroll;

	const luxuryTaxAmount = getLuxuryTaxAmount(payroll);
	const minPayrollAmount = getMinPayrollAmount(payroll);

	if (minPayrollAmount > 0) {
		chargeMinPayroll(teamSeason, tid, minPayrollAmount);
	}

	if (luxuryTaxAmount > 0) {
		chargeLuxuryTax(teamSeason, tid, luxuryTaxAmount);
	}

	return luxuryTaxAmount;
};

const chargeTaxes = (
	teamSeasons: TeamSeasons,
	payrolls: Record<number, number | undefined>,
) => {
	let collectedTax = 0;

	for (const teamSeason of teamSeasons) {
		const payroll = getPayroll(payrolls, teamSeason.tid);
		const luxuryTaxAmount = chargeTeamSeason(teamSeason, payroll);
		if (luxuryTaxAmount > 0) {
			collectedTax += luxuryTaxAmount;
		}
	}

	return collectedTax;
};

const receiveTaxShare = (
	teamSeason: TeamSeason,
	distribute: number,
	payrollCutoff: number,
) => {
	const tid = teamSeason.tid;
	teamSeason.revenues.luxuryTaxShare = distribute;
	teamSeason.cash += distribute;

	logFinanceEvent(
		"luxuryTaxDist",
		tid,
		`The ${rosterLink(tid)} received a luxury tax distribution of ${formatMillions(distribute)} for having a payroll under ${formatMillions(payrollCutoff)}.`,
	);
};

const distributeTaxShare = (
	teamSeasons: TeamSeasons,
	payrolls: Record<number, number | undefined>,
	payrollCutoff: number,
	distribute: number,
) => {
	for (const teamSeason of teamSeasons) {
		const payroll = getPayroll(payrolls, teamSeason.tid);

		if (payroll <= payrollCutoff) {
			receiveTaxShare(teamSeason, distribute, payrollCutoff);
		} else {
			teamSeason.revenues.luxuryTaxShare = 0;
		}
	}
};

const getPayrollCutoff = () =>
	g.get("salaryCapType") === "none"
		? g.get("luxuryPayroll")
		: g.get("salaryCap");

/**
 * Assess the payroll and apply minimum and luxury taxes.
 * Distribute half of the collected luxury taxes to teams under the salary cap.
 *
 * @memberOf core.finances
 * @return {Promise}
 */
const assessPayrollMinLuxury = async () => {
	const payrolls = await getPayrolls();
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[g.get("season")], [g.get("season"), "Z"]],
	);

	const collectedTax = chargeTaxes(teamSeasons, payrolls);

	const payrollCutoff = getPayrollCutoff();

	const payteams = Object.values(payrolls).filter(
		(x) => x !== undefined && x <= payrollCutoff,
	);

	if (payteams.length > 0 && collectedTax > 0) {
		const distribute = (collectedTax * 0.5) / payteams.length;
		distributeTaxShare(teamSeasons, payrolls, payrollCutoff, distribute);
	}

	await idb.cache.teamSeasons.putAll(teamSeasons);
};

export default assessPayrollMinLuxury;
