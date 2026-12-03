import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { ScheduledEvent } from "../../../common/types/gameAttributes.ts";
import { formatList } from "../../../common/formatList.ts";

export type GameAttributesEventInfo = Extract<
	ScheduledEvent,
	{ type: "gameAttributes" }
>["info"];

const formatCap = (amount: number) =>
	helpers.formatCurrency(amount / 1000, "M");

const increasedOrDecreased = (next: number, prev: number) =>
	next > prev ? "increased" : "decreased";

const salaryCapTypeText = (
	newType: string,
	prevType: string,
	newSalaryCap: number,
) => {
	if (newType === "none") {
		return "Salary cap was eliminated.";
	}
	if (prevType === "none") {
		return `${helpers.upperCaseFirstLetter(newType)} salary cap added at ${formatCap(newSalaryCap)}.`;
	}
	return `Salary cap switched to a ${newType} cap of ${formatCap(newSalaryCap)}.`;
};

const salaryCapTexts = (info: GameAttributesEventInfo) => {
	const prevType = g.get("salaryCapType");
	const prevSalaryCap = g.get("salaryCap");
	if (info.salaryCapType !== undefined && info.salaryCapType !== prevType) {
		const newSalaryCap = info.salaryCap ?? prevSalaryCap;
		return [salaryCapTypeText(info.salaryCapType, prevType, newSalaryCap)];
	}
	const newType = info.salaryCapType ?? prevType;
	if (
		info.salaryCap !== undefined &&
		info.salaryCap !== prevSalaryCap &&
		newType !== "none"
	) {
		const change = increasedOrDecreased(info.salaryCap, prevSalaryCap);
		return [
			`Salary cap ${change} from ${formatCap(prevSalaryCap)} to ${formatCap(info.salaryCap)}.`,
		];
	}
	return [];
};

const playoffByesTexts = (info: GameAttributesEventInfo) => {
	const prev = g.get("numPlayoffByes", "current");
	if (info.numPlayoffByes === undefined || info.numPlayoffByes === prev) {
		return [];
	}
	const change = increasedOrDecreased(info.numPlayoffByes, prev);
	return [`Playoff byes ${change} from ${prev} to ${info.numPlayoffByes}.`];
};

const playoffSeriesTexts = (info: GameAttributesEventInfo) => {
	const prev = g.get("numGamesPlayoffSeries", "current");
	const next = info.numGamesPlayoffSeries;
	if (next === undefined || JSON.stringify(next) === JSON.stringify(prev)) {
		return [];
	}
	if (prev.length === next.length) {
		return ["New number of playoff games per round."];
	}
	const change = increasedOrDecreased(next.length, prev.length);
	return [`Playoffs ${change} from ${prev.length} to ${next.length} rounds`];
};

const playoffTexts = (info: GameAttributesEventInfo) => [
	...playoffByesTexts(info),
	...playoffSeriesTexts(info),
];

const numGamesTexts = (info: GameAttributesEventInfo) => {
	const prev = g.get("numGames");
	if (info.numGames === undefined || info.numGames === prev) {
		return [];
	}
	const change = info.numGames > prev ? "lengthened" : "shortened";
	return [`Regular season ${change} from ${prev} to ${info.numGames} games.`];
};

const playInTexts = (info: GameAttributesEventInfo) => {
	if (info.playIn === undefined || info.playIn === g.get("playIn")) {
		return [];
	}
	return [
		info.playIn
			? `Play-in tournament added before the playoffs.`
			: `Play-in tournament removed.`,
	];
};

const seasonFormatTexts = (info: GameAttributesEventInfo) => [
	...numGamesTexts(info),
	...playInTexts(info),
];

const ALL_STAR_TYPE_TEXTS: Record<string, string> = {
	byConf: "All-Star teams will now be selected by conference.",
	top: "All-Star teams will now be made up of the top players in the league, regardless of conference.",
};

const draftAndAllStarTexts = (info: GameAttributesEventInfo) => {
	const texts: string[] = [];
	if (info.draftType !== undefined && info.draftType !== g.get("draftType")) {
		const url = helpers.leagueUrl(["draft_lottery"]);
		texts.push(`New <a href="${url}">draft lottery</a> format.`);
	}

	const allStarText = ALL_STAR_TYPE_TEXTS[info.allStarType ?? ""];
	if (
		info.draftType !== undefined &&
		info.allStarType !== g.get("allStarType") &&
		allStarText
	) {
		texts.push(allStarText);
	}
	return texts;
};

const luxuryTaxTexts = (info: GameAttributesEventInfo) => {
	const prevLuxuryTax = g.get("luxuryTax");
	if (info.luxuryTax === undefined || info.luxuryTax === prevLuxuryTax) {
		return [];
	}
	if (prevLuxuryTax === 0) {
		return [
			`Luxury tax instituted for teams with payrolls over ${helpers.formatCurrency((info.luxuryPayroll ?? g.get("luxuryPayroll")) / 1000, "M")}`,
		];
	}
	return [`Luxury tax changed from ${prevLuxuryTax} to ${info.luxuryTax}`];
};

const listAwards = (shortNames: string[]) =>
	`${formatList(shortNames)} ${helpers.plural("award", shortNames.length)}`;

const awardsTexts = (info: GameAttributesEventInfo) => {
	if (info.awards === undefined) {
		return [];
	}
	const prevShortNames = new Set(
		g.get("awards").map((award) => award.shortName),
	);
	const newShortNames = new Set(info.awards.map((award) => award.shortName));
	const added = Array.from(newShortNames.difference(prevShortNames));
	const removed = Array.from(prevShortNames.difference(newShortNames));

	const parts = [
		added.length > 0 ? `Added ${listAwards(added)}` : undefined,
		removed.length > 0 ? `removed ${listAwards(removed)}` : undefined,
	].filter((part) => part !== undefined);
	if (parts.length === 0) {
		return [];
	}
	return [helpers.upperCaseFirstLetter(parts.join(" and "))];
};

export const gameAttributesTexts = (info: GameAttributesEventInfo) => [
	...salaryCapTexts(info),
	...playoffTexts(info),
	...seasonFormatTexts(info),
	...draftAndAllStarTexts(info),
	...luxuryTaxTexts(info),
	...awardsTexts(info),
];
