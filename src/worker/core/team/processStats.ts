import { qbRat } from "@fne/football";
import { advancedStatFunctions } from "../../../common/processPlayerStats.ts";
import type { TeamStatAttr, TeamStats } from "../../../common/types/team.ts";
import helpers from "../../util/helpers.ts";

type AdvancedFunction =
	(typeof advancedStatFunctions)[keyof typeof advancedStatFunctions];
type AdvancedInput = Parameters<AdvancedFunction>[0];
type StatFormula = (ts: TeamStats) => number | undefined;

const ADVANCED: Record<string, AdvancedFunction | undefined> =
	advancedStatFunctions;
const OPP = "opp";

const oppView = (ts: TeamStats): AdvancedInput =>
	new Proxy(ts, {
		get: (target, key: string) =>
			target[`${OPP}${helpers.upperCaseFirstLetter(key)}` as keyof TeamStats],
	});

// The player rates applied to team totals, and to the opponent totals for the opp versions
const advancedTeamStat = (ts: TeamStats, stat: string) => {
	const own = ADVANCED[stat];
	if (own) {
		return { value: own(ts) };
	}
	if (!stat.startsWith(OPP)) {
		return undefined;
	}
	const base = stat.slice(OPP.length);
	const opp = ADVANCED[base.charAt(0).toLowerCase() + base.slice(1)];
	return opp ? { value: opp(oppView(ts)) } : undefined;
};

const TEAM_SCORING_FORMULAS: Record<string, StatFormula> = {
	mov: (ts) => (ts.pts - ts.oppPts) / ts.gp,
	ptsPerGame: (ts) => ts.pts / ts.gp,
	yds: (ts) => ts.pssYds + ts.rusYds,
	ydsPerPlay: (ts) => (ts.pssYds + ts.rusYds) / (ts.pss + ts.rus + ts.pssSk),
	tov: (ts) => ts.fmbLost + ts.pssInt,
	ply: (ts) => ts.pss + ts.rus + ts.pssSk,
	drivesScoringPct: (ts) => helpers.percentage(ts.pssTD + ts.rusTD, ts.drives),
	drivesTurnoverPct: (ts) =>
		helpers.percentage(ts.fmbLost + ts.pssInt, ts.drives),
	avgFieldPosition: (ts) => ts.totStartYds / ts.drives,
	timePerDrive: (ts) => ts.timePos / ts.drives,
	playsPerDrive: (ts) => (ts.pss + ts.rus + ts.pssSk) / ts.drives,
	ydsPerDrive: (ts) => (ts.pssYds + ts.rusYds) / ts.drives,
	ptsPerDrive: (ts) => ts.pts / ts.drives,
	ydsPerTouch: (ts) => (ts.rusYds + ts.recYds) / (ts.rus + ts.rec),
	ydsFromScrimmage: (ts) => ts.rusYds + ts.recYds,
};

const TEAM_PASSING_FORMULAS: Record<string, StatFormula> = {
	pssYdsPerGame: (ts) => ts.pssYds / ts.gp,
	pssNetYdsPerAtt: (ts) => (ts.pssYds - ts.pssSkYds) / (ts.pss + ts.pssSk),
	cmpPct: (ts) => helpers.percentage(ts.pssCmp, ts.pss),
	qbRat: (ts) => qbRat(ts),
	pssTDPct: (ts) => helpers.percentage(ts.pssTD, ts.pss),
	pssIntPct: (ts) => helpers.percentage(ts.pssInt, ts.pss),
	pssYdsPerAtt: (ts) => ts.pssYds / ts.pss,
	pssAdjYdsPerAtt: (ts) =>
		(ts.pssYds + 20 * ts.pssTD - 45 * ts.pssInt) / ts.pss,
	pssYdsPerCmp: (ts) => ts.pssYds / ts.pssCmp,
	pssAdjNetYdsPerAtt: (ts) =>
		(ts.pssYds + 20 * ts.pssTD - 45 * ts.pssInt - ts.pssSkYds) /
		(ts.pss + ts.pssSk),
	pssSkPct: (ts) => helpers.percentage(ts.pssSk, ts.pssSk + ts.pss),
};

const TEAM_GROUND_FORMULAS: Record<string, StatFormula> = {
	rusYdsPerGame: (ts) => ts.rusYds / ts.gp,
	rusYdsPerAtt: (ts) => ts.rusYds / ts.rus,
	rusPerGame: (ts) => ts.rus / ts.gp,
	defTck: (ts) => ts.defTckSolo + ts.defTckAst,
	allPurposeYds: (ts) =>
		ts.rusYds + ts.recYds + ts.prYds + ts.krYds + ts.defIntYds + ts.defFmbYds,
	allTD: (ts) =>
		ts.rusTD + ts.recTD + ts.prTD + ts.krTD + ts.defFmbTD + ts.defIntTD,
	recYdsPerRec: (ts) => ts.recYds / ts.rec,
	recPerGame: (ts) => ts.rec / ts.gp,
	recYdsPerGame: (ts) => ts.recYds / ts.gp,
	recCatchPct: (ts) => helpers.percentage(ts.rec, ts.tgt),
	touches: (ts) => ts.rus + ts.rec,
	rusRecTD: (ts) => ts.rusTD + ts.recTD,
};

const TEAM_KICKING_FORMULAS: Record<string, StatFormula> = {
	fg: (ts) => ts.fg0 + ts.fg20 + ts.fg30 + ts.fg40 + ts.fg50,
	fga: (ts) => ts.fga0 + ts.fga20 + ts.fga30 + ts.fga40 + ts.fga50,
	fgPct: (ts) =>
		helpers.percentage(
			ts.fg0 + ts.fg20 + ts.fg30 + ts.fg40 + ts.fg50,
			ts.fga0 + ts.fga20 + ts.fga30 + ts.fga40 + ts.fga50,
		),
	xpPct: (ts) => helpers.percentage(ts.xp, ts.xpa),
	kickingPts: (ts) =>
		3 * (ts.fg0 + ts.fg20 + ts.fg30 + ts.fg40 + ts.fg50) + ts.xp,
	pntYdsPerAtt: (ts) => ts.pntYds / ts.pnt,
	prYdsPerAtt: (ts) => ts.prYds / ts.pr,
	krYdsPerAtt: (ts) => ts.krYds / ts.kr,
	koTBPct: (ts) => helpers.percentage(ts.koTB, ts.ko),
	koYdsPerAtt: (ts) => helpers.ratio(ts.koYds, ts.ko),
	okRecPct: (ts) => helpers.percentage(ts.okRec, ts.ok),
	pntTBPct: (ts) => helpers.percentage(ts.pntTB, ts.pnt),
	pntIn20Pct: (ts) => helpers.percentage(ts.pntIn20, ts.pnt),
};

const TEAM_PROTECTION_FORMULAS: Record<string, StatFormula> = {
	pbwr: (ts) => helpers.percentage(ts.pbw, ts.pba),
	rbwr: (ts) => helpers.percentage(ts.rbw, ts.rba),
	skAlwPct: (ts) => helpers.percentage(ts.skAlw, ts.pba),
};

const OPP_SCORING_FORMULAS: Record<string, StatFormula> = {
	oppMov: (ts) => (ts.oppPts - ts.pts) / ts.gp,
	oppPtsPerGame: (ts) => ts.oppPts / ts.gp,
	oppYds: (ts) => ts.oppPssYds + ts.oppRusYds,
	oppYdsPerPlay: (ts) =>
		(ts.oppPssYds + ts.oppRusYds) / (ts.oppPss + ts.oppRus + ts.oppPssSk),
	oppTov: (ts) => ts.oppFmbLost + ts.oppPssInt,
	oppPly: (ts) => ts.oppPss + ts.oppRus + ts.oppPssSk,
	oppDrivesScoringPct: (ts) =>
		helpers.percentage(ts.oppPssTD + ts.oppRusTD, ts.oppDrives),
	oppDrivesTurnoverPct: (ts) =>
		helpers.percentage(ts.oppFmbLost + ts.oppPssInt, ts.oppDrives),
	oppAvgFieldPosition: (ts) => ts.oppTotStartYds / ts.oppDrives,
	oppTimePerDrive: (ts) => ts.oppTimePos / ts.oppDrives,
	oppPlaysPerDrive: (ts) =>
		(ts.oppPss + ts.oppRus + ts.oppPssSk) / ts.oppDrives,
	oppYdsPerDrive: (ts) => (ts.oppPssYds + ts.oppRusYds) / ts.oppDrives,
	oppPtsPerDrive: (ts) => ts.oppPts / ts.oppDrives,
	oppYdsPerTouch: (ts) =>
		(ts.oppRusYds + ts.oppRecYds) / (ts.oppRus + ts.oppRec),
	oppYdsFromScrimmage: (ts) => ts.oppRusYds + ts.oppRecYds,
};

const OPP_PASSING_FORMULAS: Record<string, StatFormula> = {
	oppPssNetYdsPerAtt: (ts) =>
		(ts.oppPssYds - ts.oppPssSkYds) / (ts.oppPss + ts.oppPssSk),
	oppPssTDPct: (ts) => helpers.percentage(ts.oppPssTD, ts.oppPss),
	oppPssIntPct: (ts) => helpers.percentage(ts.oppPssInt, ts.oppPss),
	oppPssYdsPerAtt: (ts) => ts.oppPssYds / ts.oppPss,
	oppPssAdjYdsPerAtt: (ts) =>
		(ts.oppPssYds + 20 * ts.oppPssTD - 45 * ts.oppPssInt) / ts.oppPss,
	oppPssYdsPerCmp: (ts) => ts.oppPssYds / ts.oppPssCmp,
	oppPssAdjNetYdsPerAtt: (ts) =>
		(ts.oppPssYds + 20 * ts.oppPssTD - 45 * ts.oppPssInt - ts.oppPssSkYds) /
		(ts.oppPss + ts.oppPssSk),
	oppPssSkPct: (ts) => helpers.percentage(ts.oppPssSk, ts.oppPssSk + ts.oppPss),
	oppPssYdsPerGame: (ts) => ts.oppPssYds / ts.gp,
	oppQbRat: (ts) =>
		qbRat({
			pss: ts.oppPss,
			pssCmp: ts.oppPssCmp,
			pssInt: ts.oppPssInt,
			pssYds: ts.oppPssYds,
			pssTD: ts.oppPssTD,
		}),
	oppCmpPct: (ts) => helpers.percentage(ts.oppPssCmp, ts.oppPss),
};

const OPP_GROUND_FORMULAS: Record<string, StatFormula> = {
	oppRusYdsPerAtt: (ts) => ts.oppRusYds / ts.oppRus,
	oppRusPerGame: (ts) => ts.oppRus / ts.gp,
	oppRusYdsPerGame: (ts) => ts.oppRusYds / ts.gp,
	oppDefTck: (ts) => ts.oppDefTckSolo + ts.oppDefTckAst,
	oppAllPurposeYds: (ts) =>
		ts.oppRusYds +
		ts.oppRecYds +
		ts.oppPrYds +
		ts.oppKrYds +
		ts.oppDefIntYds +
		ts.oppDefFmbYds,
	oppAllTD: (ts) =>
		ts.oppRusTD +
		ts.oppRecTD +
		ts.oppPrTD +
		ts.oppKrTD +
		ts.oppDefFmbTD +
		ts.oppDefIntTD,
	oppRecYdsPerRec: (ts) => ts.oppRecYds / ts.oppRec,
	oppRecPerGame: (ts) => ts.oppRec / ts.gp,
	oppRecYdsPerGame: (ts) => ts.oppRecYds / ts.gp,
	oppRecCatchPct: (ts) => helpers.percentage(ts.oppRec, ts.oppTgt),
	oppTouches: (ts) => ts.oppRus + ts.oppRec,
	oppRusRecTD: (ts) => ts.oppRusTD + ts.oppRecTD,
};

const OPP_KICKING_FORMULAS: Record<string, StatFormula> = {
	oppFg: (ts) => ts.oppFg0 + ts.oppFg20 + ts.oppFg30 + ts.oppFg40 + ts.oppFg50,
	oppFga: (ts) =>
		ts.oppFga0 + ts.oppFga20 + ts.oppFga30 + ts.oppFga40 + ts.oppFga50,
	oppFgPct: (ts) =>
		helpers.percentage(
			ts.oppFg0 + ts.oppFg20 + ts.oppFg30 + ts.oppFg40 + ts.oppFg50,
			ts.oppFga0 + ts.oppFga20 + ts.oppFga30 + ts.oppFga40 + ts.oppFga50,
		),
	oppXpPct: (ts) => helpers.percentage(ts.oppXp, ts.oppXpa),
	oppKickingPts: (ts) =>
		3 * (ts.oppFg0 + ts.oppFg20 + ts.oppFg30 + ts.oppFg40 + ts.oppFg50) +
		ts.oppXp,
	oppPntYdsPerAtt: (ts) => ts.oppPntYds / ts.oppPnt,
	oppPrYdsPerAtt: (ts) => ts.oppPrYds / ts.oppPr,
	oppKrYdsPerAtt: (ts) => ts.oppKrYds / ts.oppKr,
	oppKoTBPct: (ts) => helpers.percentage(ts.oppKoTB, ts.oppKo),
	oppKoYdsPerAtt: (ts) => helpers.ratio(ts.oppKoYds, ts.oppKo),
	oppOkRecPct: (ts) => helpers.percentage(ts.oppOkRec, ts.oppOk),
	oppPntTBPct: (ts) => helpers.percentage(ts.oppPntTB, ts.oppPnt),
	oppPntIn20Pct: (ts) => helpers.percentage(ts.oppPntIn20, ts.oppPnt),
};

const OPP_PROTECTION_FORMULAS: Record<string, StatFormula> = {
	oppPbwr: (ts) => helpers.percentage(ts.oppPbw, ts.oppPba),
	oppRbwr: (ts) => helpers.percentage(ts.oppRbw, ts.oppRba),
	oppSkAlwPct: (ts) => helpers.percentage(ts.oppSkAlw, ts.oppPba),
};

const STAT_FORMULAS = new Map<string, StatFormula>(
	[
		TEAM_SCORING_FORMULAS,
		TEAM_PASSING_FORMULAS,
		TEAM_GROUND_FORMULAS,
		TEAM_KICKING_FORMULAS,
		TEAM_PROTECTION_FORMULAS,
		OPP_SCORING_FORMULAS,
		OPP_PASSING_FORMULAS,
		OPP_GROUND_FORMULAS,
		OPP_KICKING_FORMULAS,
		OPP_PROTECTION_FORMULAS,
	].flatMap((formulas) => Object.entries(formulas)),
);

const computeStat = (ts: TeamStats, stat: TeamStatAttr) => {
	const advanced = advancedTeamStat(ts, stat);
	if (advanced) {
		return advanced.value;
	}
	const formula = STAT_FORMULAS.get(stat);
	return formula ? formula(ts) : ts[stat];
};

// A team that has played no games has no meaningful stats, other than which row it is
const emptyStat = (ts: Partial<TeamStats>, stat: TeamStatAttr) =>
	stat === "season" || stat === "playoffs" ? ts[stat] : 0;

// A screen with no stats yet passes an empty row
const hasGames = (ts: Partial<TeamStats>): ts is TeamStats => (ts.gp ?? 0) > 0;

const processStats = (
	ts: Partial<TeamStats>,
	stats: Readonly<TeamStatAttr[]>,
	playoffs: boolean,
) => {
	const row: Record<string, number | boolean | undefined> = {};
	for (const stat of stats) {
		row[stat] = hasGames(ts) ? computeStat(ts, stat) : emptyStat(ts, stat);
	}

	// Since they come in same stream, always need to be able to distinguish
	row.playoffs = ts.playoffs ?? playoffs;
	return row;
};

export default processStats;
