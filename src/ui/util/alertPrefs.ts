import type { LogEventType } from "../../common/types/events.ts";
import { safeLocalStorage } from "./safeLocalStorage.ts";

// Errors, saves and other replies to the user's own action are not listed, so they always show
const ALERT_GROUPS = {
	results: ["gameWon", "gameLost", "gameTied"],
	injuries: ["injured", "injuredList"],
	recoveries: ["healed", "healedList"],
	moves: ["trade", "freeAgent", "reSigned", "release", "refuseToSign"],
	draft: ["draft", "draftLottery"],
	honors: [
		"award",
		"playerFeat",
		"hallOfFame",
		"retiredJersey",
		"madePlayoffs",
		"playoffs",
		"achievement",
	],
	retirements: ["retired", "retiredList"],
	league: [
		"executiveChange",
		"newTeam",
		"teamContraction",
		"teamExpansion",
		"teamLogo",
		"teamRelocation",
		"teamRename",
		"tragedy",
		"ageFraud",
		"luxuryTax",
		"luxuryTaxDist",
		"minPayroll",
		"sisyphus",
		"sisyphusTeam",
	],
} as const satisfies Record<string, readonly LogEventType[]>;

export type AlertGroup = keyof typeof ALERT_GROUPS;

export const ALERT_GROUP_KEYS = Object.keys(ALERT_GROUPS) as AlertGroup[];

const STORAGE_KEY = "mutedAlerts";

const isAlertGroup = (value: unknown): value is AlertGroup =>
	typeof value === "string" && value in ALERT_GROUPS;

const parseGroups = (json: string): AlertGroup[] => {
	try {
		const value: unknown = JSON.parse(json);
		return Array.isArray(value) ? value.filter(isAlertGroup) : [];
	} catch {
		return [];
	}
};

export const getMutedAlerts = (): AlertGroup[] =>
	parseGroups(safeLocalStorage.getItem(STORAGE_KEY) ?? "[]");

export const setMutedAlerts = (groups: readonly AlertGroup[]) => {
	if (groups.length === 0) {
		safeLocalStorage.removeItem(STORAGE_KEY);
	} else {
		safeLocalStorage.setItem(STORAGE_KEY, JSON.stringify(groups));
	}
};

const GROUP_TYPES: Record<AlertGroup, readonly LogEventType[]> = ALERT_GROUPS;

const groupOf = (type: LogEventType) =>
	ALERT_GROUP_KEYS.find((group) => GROUP_TYPES[group].includes(type));

export const isAlertMuted = (type: LogEventType) => {
	const group = groupOf(type);
	return group !== undefined && getMutedAlerts().includes(group);
};
