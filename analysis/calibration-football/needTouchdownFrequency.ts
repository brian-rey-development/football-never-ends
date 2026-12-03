import { needsTouchdown, type RuleState } from "@fne/football/sim";
import { parseRow, toRuleState, isCountable } from "./fourthDownDecisions.ts";
import { NFL_PERIODS } from "./constants.ts";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import type { RowReader } from "./rowReader.ts";

const COLUMNS = [
	"season_type",
	"season",
	"game_id",
	"drive",
	"play_type",
	"down",
	"ydstogo",
	"yardline_100",
	"qb_kneel",
	"qb_spike",
	"two_point_attempt",
	"score_differential",
	"qtr",
	"posteam",
	"defteam",
	"posteam_timeouts_remaining",
	"quarter_seconds_remaining",
] as const;

const TEAMS_PER_GAME = 2;
const PERCENT = 100;

type Tally = {
	games: Set<string>;
	fourthDowns: number;
	trailingTeamGames: Set<string>;
	needTouchdownFourthDowns: number;
	needTouchdownPlays: number;
};

const ruleStateOf = (row: RowReader<(typeof COLUMNS)[number]>) => {
	const parsed = parseRow(row);
	return parsed ? { parsed } : undefined;
};

// Mirrors the harness in fourthDownTeams.test.ts, which counts the same three things in simulated games, so the share of games that reach a needs-a-touchdown spot and the fourth downs inside it can be compared with the NFL one at a time
const main = async () => {
	const tally: Tally = {
		games: new Set(),
		fourthDowns: 0,
		trailingTeamGames: new Set(),
		needTouchdownFourthDowns: 0,
		needTouchdownPlays: 0,
	};
	for (const season of SEASONS) {
		const firstOvertimeDrive = new Map<string, number>();
		for await (const row of readNflRows(seasonPath(season), COLUMNS)) {
			if (row.text("season_type") !== "REG") {
				continue;
			}
			const game = row.text("game_id");
			tally.games.add(game);
			const parsed = ruleStateOf(row)?.parsed;
			if (!parsed) {
				continue;
			}
			if (parsed.quarter === NFL_PERIODS + 1) {
				const first = firstOvertimeDrive.get(game) ?? parsed.drive;
				firstOvertimeDrive.set(game, Math.min(first, parsed.drive));
			}
			const state: RuleState = toRuleState(
				parsed,
				firstOvertimeDrive.get(game),
			);
			if (needsTouchdown(state)) {
				tally.trailingTeamGames.add(`${game}/${row.text("posteam")}`);
			}
			if (needsTouchdown({ ...state, scoreDiff: -state.scoreDiff })) {
				tally.trailingTeamGames.add(`${game}/${row.text("defteam")}`);
			}
			const isPlay = ["pass", "run", "punt", "field_goal"].includes(
				row.text("play_type"),
			);
			if (
				isPlay &&
				!row.flag("qb_kneel") &&
				!row.flag("qb_spike") &&
				needsTouchdown(state)
			) {
				tally.needTouchdownPlays += 1;
			}
			if (isCountable(row)) {
				tally.fourthDowns += 1;
				tally.needTouchdownFourthDowns += needsTouchdown(state) ? 1 : 0;
			}
		}
	}
	const teamGames = tally.games.size * TEAMS_PER_GAME;
	const trailing = tally.trailingTeamGames.size;
	console.log(
		`NFL ${SEASONS.join(", ")} regular season: ${teamGames} team games`,
	);
	console.log(
		`Fourth downs per team game: ${(tally.fourthDowns / teamGames).toFixed(2)}`,
	);
	console.log(
		`Team games trailing by more than 3 with 2:00 or less left: ${((PERCENT * trailing) / teamGames).toFixed(1)}%`,
	);
	console.log(
		`Fourth downs in a needs-a-touchdown spot per such team game: ${(tally.needTouchdownFourthDowns / trailing).toFixed(2)}`,
	);
	console.log(
		`Scrimmage plays in a needs-a-touchdown spot per such team game: ${(tally.needTouchdownPlays / trailing).toFixed(2)}`,
	);
	console.log(
		`Share of fourth downs in a needs-a-touchdown spot: ${((PERCENT * tally.needTouchdownFourthDowns) / tally.fourthDowns).toFixed(1)}%`,
	);
};

await main();
