import { medianOr } from "@fne/kernel";
import type { DriveResult, SummaryDrive, PairedRow } from "@fne/football";
import type { Game } from "../../../common/types/game.ts";

export type TeamDrives = { offense: SummaryDrive[]; defense: SummaryDrive[] };

type DriveGroup = {
	key: string;
	label: string;
	matches: (d: SummaryDrive) => boolean;
};

const T = 0;
const START = 1;
const RESULT = 5;

const ofResult =
	(...results: DriveResult[]) =>
	(d: SummaryDrive) =>
		results.includes(d[RESULT]);

const startBetween = (lo: number, hi: number) => (d: SummaryDrive) =>
	d[START] >= lo && d[START] <= hi;

const DRIVE_OUTCOMES: DriveGroup[] = [
	{ key: "td", label: "Touchdown", matches: ofResult("Touchdown") },
	{ key: "fg", label: "Field goal", matches: ofResult("Field goal") },
	{ key: "missed", label: "Missed field goal", matches: ofResult("Missed FG") },
	{ key: "punt", label: "Punt", matches: ofResult("Punt") },
	{
		key: "turnover",
		label: "Turnover",
		matches: ofResult("Interception", "Fumble"),
	},
	{ key: "downs", label: "Turnover on downs", matches: ofResult("Downs") },
	{
		key: "other",
		label: "End of half or safety",
		matches: ofResult("End of half", "End of game", "Safety"),
	},
];

const START_BUCKETS: DriveGroup[] = [
	{ key: "own1", label: "Own 1 to 20", matches: startBetween(0, 20) },
	{ key: "own21", label: "Own 21 to 40", matches: startBetween(21, 40) },
	{ key: "mid", label: "Own 41 to opp 41", matches: startBetween(41, 59) },
	{ key: "opp40", label: "Opp 40 to 21", matches: startBetween(60, 79) },
	{ key: "redZone", label: "Red zone", matches: startBetween(80, 100) },
];

// The summary does not record the try, so a touchdown drive counts the usual 7
const DRIVE_POINTS: Partial<Record<DriveResult, number>> = {
	Touchdown: 7,
	"Field goal": 3,
};

const finished = (d: SummaryDrive) => d[RESULT] !== "In progress";

const entry = (map: Map<number, TeamDrives>, tid: number) => {
	const found = map.get(tid) ?? { offense: [], defense: [] };
	map.set(tid, found);
	return found;
};

export const drivesByTeam = (games: Game[]) => {
	const map = new Map<number, TeamDrives>();
	for (const game of games) {
		for (const d of (game.matchSummary?.drives ?? []).filter(finished)) {
			const t = d[T];
			entry(map, game.teams[t].tid).offense.push(d);
			entry(map, game.teams[t === 0 ? 1 : 0].tid).defense.push(d);
		}
	}
	return map;
};

const share = (drives: SummaryDrive[], group: DriveGroup) =>
	drives.length > 0 ? drives.filter(group.matches).length / drives.length : 0;

const pointsPer = (drives: SummaryDrive[], group: DriveGroup) => {
	const inGroup = drives.filter(group.matches);
	const points = inGroup.reduce(
		(sum, d) => sum + (DRIVE_POINTS[d[RESULT]] ?? 0),
		0,
	);
	return inGroup.length > 0 ? points / inGroup.length : 0;
};

const pairedRows = (
	tid: number,
	byTeam: Map<number, TeamDrives>,
	groups: DriveGroup[],
	measure: (drives: SummaryDrive[], group: DriveGroup) => number,
): PairedRow[] => {
	const own = byTeam.get(tid) ?? { offense: [], defense: [] };
	const all = [...byTeam.values()];
	return groups.map((group) => ({
		key: group.key,
		label: group.label,
		offense: measure(own.offense, group),
		defense: measure(own.defense, group),
		offenseMedian: medianOr(
			all.map((t) => measure(t.offense, group)),
			0,
		),
		defenseMedian: medianOr(
			all.map((t) => measure(t.defense, group)),
			0,
		),
	}));
};

export const driveOutcomeRows = (
	tid: number,
	byTeam: Map<number, TeamDrives>,
) => pairedRows(tid, byTeam, DRIVE_OUTCOMES, share);

export const pointsByStartRows = (
	tid: number,
	byTeam: Map<number, TeamDrives>,
) => pairedRows(tid, byTeam, START_BUCKETS, pointsPer);
