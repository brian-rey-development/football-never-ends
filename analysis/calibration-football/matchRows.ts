import type { Down } from "@fne/football";
import type { RowReader } from "./rowReader.ts";

export const MATCH_COLUMNS = [
	"game_id",
	"posteam_type",
	"qtr",
	"down",
	"ydstogo",
	"yardline_100",
	"game_seconds_remaining",
	"half_seconds_remaining",
	"score_differential",
	"posteam_timeouts_remaining",
	"defteam_timeouts_remaining",
	"spread_line",
	"result",
	"ep",
	"wp",
	"vegas_wp",
] as const;

export type MatchReader = RowReader<(typeof MATCH_COLUMNS)[number]>;

export type MatchRow = {
	season: number;
	gameId: string;
	down: Down;
	toGo: number;
	yardsToGoal: number;
	secondsLeft: number;
	halfSecondsLeft: number;
	scoreDiff: number;
	timeoutsOffense: number;
	timeoutsDefense: number;
	spread: number;
	won: boolean;
	nflEp: number;
	nflWp: number;
	vegasWp: number;
};

const REGULATION_QUARTERS = 4;
const HOME = "home";
const DOWNS: readonly number[] = [1, 2, 3, 4];

type Fields = {
	[K in keyof MatchRow]: MatchRow[K] | undefined;
};

const fields = (r: MatchReader, season: number): Fields => {
	const isHome = r.text("posteam_type") === HOME;
	const spreadLine = r.number("spread_line");
	const result = r.number("result");
	const down = r.number("down");
	return {
		season,
		gameId: r.id("game_id"),
		down:
			down !== undefined && DOWNS.includes(down) ? (down as Down) : undefined,
		toGo: r.number("ydstogo"),
		yardsToGoal: r.number("yardline_100"),
		secondsLeft: r.number("game_seconds_remaining"),
		halfSecondsLeft: r.number("half_seconds_remaining"),
		scoreDiff: r.number("score_differential"),
		timeoutsOffense: r.number("posteam_timeouts_remaining"),
		timeoutsDefense: r.number("defteam_timeouts_remaining"),
		spread:
			spreadLine === undefined ? undefined : isHome ? spreadLine : -spreadLine,
		won:
			result === undefined || result === 0 ? undefined : isHome === result > 0,
		nflEp: r.number("ep"),
		nflWp: r.number("wp"),
		vegasWp: r.number("vegas_wp"),
	};
};

const isComplete = (f: Fields): f is MatchRow =>
	Object.values(f).every((v) => v !== undefined);

// Regulation snaps with a down, whose game did not end in a tie. The possession team's view, so a home possession reads the spread and result as they are and an away possession reads them reversed
export const toMatchRow = (
	r: MatchReader,
	season: number,
): MatchRow | undefined => {
	const quarter = r.number("qtr");
	if (quarter === undefined || quarter > REGULATION_QUARTERS) {
		return undefined;
	}
	const f = fields(r, season);
	return isComplete(f) ? f : undefined;
};

export async function* matchRows(
	rows: AsyncIterable<MatchReader>,
	season: number,
): AsyncGenerator<MatchRow> {
	for await (const r of rows) {
		const row = toMatchRow(r, season);
		if (row) {
			yield row;
		}
	}
}
