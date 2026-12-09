import {
	MAX_CONVERSION_DISTANCE,
	PUNT_BUCKET_YARDS,
	PUNT_FIRST_BUCKET,
	type FourthDownValueTables,
} from "@fne/football/sim";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import type { RowReader } from "./rowReader.ts";

const COLUMNS = [
	"season_type",
	"game_id",
	"posteam",
	"play_type",
	"down",
	"ydstogo",
	"yardline_100",
	"first_down",
	"touchdown",
	"interception",
	"fumble_lost",
] as const;

type Row = RowReader<(typeof COLUMNS)[number]>;
type Tally = { total: number; count: number };
type PendingPunt = { bucket: number; team: string; game: string };

const CONVERSION_DOWNS = new Set([3, 4]);
const SCRIMMAGE_PLAYS = new Set(["run", "pass"]);
const PUNT_BUCKETS = Math.floor(99 / PUNT_BUCKET_YARDS) - PUNT_FIRST_BUCKET + 1;
const DECIMALS = 3;

const tallies = (length: number): Tally[] =>
	Array.from({ length }, () => ({ total: 0, count: 0 }));

const add = (tally: Tally | undefined, value: number) => {
	if (tally) {
		tally.total += value;
		tally.count += 1;
	}
};

const means = (rows: readonly Tally[], label: string) =>
	rows.map(({ total, count }, i) => {
		if (count === 0) {
			throw new Error(`No ${label} sample at index ${i}`);
		}
		return Number((total / count).toFixed(DECIMALS));
	});

const converted = (r: Row) =>
	r.flag("first_down") ||
	(r.flag("touchdown") && !r.flag("interception") && !r.flag("fumble_lost"));

// Third downs are pooled with fourth downs, which alone are too few by distance and are chosen by teams that like their odds
const addConversion = (r: Row, conversion: Tally[]) => {
	const toGo = r.number("ydstogo");
	if (
		toGo === undefined ||
		!CONVERSION_DOWNS.has(r.number("down") ?? 0) ||
		!SCRIMMAGE_PLAYS.has(r.text("play_type"))
	) {
		return;
	}
	const distance = Math.max(1, Math.min(toGo, MAX_CONVERSION_DISTANCE));
	add(conversion[distance - 1], converted(r) ? 1 : 0);
};

const puntFrom = (r: Row): PendingPunt | undefined => {
	const yardsToGoal = r.number("yardline_100");
	return r.text("play_type") === "punt" && yardsToGoal !== undefined
		? {
				bucket: Math.floor(yardsToGoal / PUNT_BUCKET_YARDS) - PUNT_FIRST_BUCKET,
				team: r.text("posteam"),
				game: r.text("game_id"),
			}
		: undefined;
};

// Returns the punt still waiting for the first snap that follows it, where the receiving team's field position is read
const addLanding = (
	r: Row,
	pending: PendingPunt | undefined,
	landing: Tally[],
) => {
	const yardsToGoal = r.number("yardline_100");
	if (!pending || r.number("down") !== 1 || yardsToGoal === undefined) {
		return puntFrom(r) ?? pending;
	}
	if (
		pending.game === r.text("game_id") &&
		pending.team !== r.text("posteam")
	) {
		add(landing[pending.bucket], yardsToGoal);
	}
	return puntFrom(r);
};

export const readValueTables = async (): Promise<FourthDownValueTables> => {
	const conversion = tallies(MAX_CONVERSION_DISTANCE);
	const landing = tallies(PUNT_BUCKETS);
	for (const season of SEASONS) {
		let pending: PendingPunt | undefined;
		for await (const row of readNflRows(seasonPath(season), COLUMNS)) {
			if (row.text("season_type") === "REG") {
				addConversion(row, conversion);
				pending = addLanding(row, pending, landing);
			}
		}
	}
	return {
		conversion: means(conversion, "conversion"),
		puntLanding: means(landing, "punt landing"),
	};
};
