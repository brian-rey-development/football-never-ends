import { afterAll, assert, beforeAll, describe, test } from "vitest";
import targets from "../../analysis/calibration-college/targets.json" with { type: "json" };
import type { CollegeTeam } from "@fne/college";
import type { Player } from "../common/types/player.ts";
import { envFlag, envInteger } from "./engine/calibrationNode.ts";
import { discardPending } from "../worker/core/college/io/db.ts";
import {
	toRosterPlayer,
	COLLEGE_VIEW,
	positionMeans,
	weekDepth,
	REGULAR_WEEKS,
	type SeasonSim,
} from "@fne/college";
import { buildEngineTeam } from "../worker/core/college/ports/engineTeam.ts";
import { playGame } from "../worker/core/college/ports/game.ts";
import { runOffseason } from "../worker/core/college/runtime/offseason.ts";
import {
	loadSeasonInput,
	type SeasonInput,
	simulateSeason,
} from "../worker/core/college/runtime/season.ts";
import { buildWorld } from "../worker/core/college/runtime/world.ts";
import g from "../worker/util/g.ts";
import local from "../worker/util/local.ts";
import { loadNames } from "../worker/util/loadNames.ts";
import { closeFakeLeague, openFakeLeague } from "./fakeLeague.ts";
import { mean } from "./harness/stats.ts";

const LID = 7815;
const START = 2026;
const SEASONS = 3;
const DEFAULT_SEED = 20261204;
const TIMEOUT = 900_000;
const BLOWOUT = 21;
const MIN_STARTER_PLAYS = 150;

const STYLE = targets.style;
const RELATIVE = 0.05;
const PASS_SHARE_TOLERANCE = 0.02;
// The public data has 0.085 between teams. The engine's game script compresses it, and the spread asked for is three quarters of the real one.
const MIN_PASS_SHARE_SD = 0.065;
// The engine spike of the design reached 12.5 against a real 16.3. The floor asks for most of the gap, and the rest is recorded in the design as open.
const MIN_MARGIN = 14.5;
const MIN_BLOWOUT_SHARE = 0.27;
const MIN_COMPLETION = 0.58;
const MAX_COMPLETION = 0.66;
// Wall time on a shared machine moved between 5.5 and 11 seconds for the same code, so the bound is on what a season adds to its 780 engine games
const MAX_OVERHEAD = 0.3;

type Played = { input: SeasonInput; sim: SeasonSim; seconds: number };

type TeamLine = { pass: number; rush: number; points: number; games: number };

const sd = (values: number[]) => {
	const center = mean(values);
	return Math.sqrt(mean(values.map((value) => (value - center) ** 2)));
};

const games = (played: Played[]) =>
	played.flatMap(({ sim }) => sim.weeks.flatMap((week) => week.games));

const emptyLine = (): TeamLine => ({ pass: 0, rush: 0, points: 0, games: 0 });

// One line for each program in each season
const teamLines = ({ sim }: Played) => {
	const lines = new Map<number, TeamLine>();
	const of = (ctid: number) =>
		lines.get(ctid) ?? lines.set(ctid, emptyLine()).get(ctid)!;
	for (const game of sim.weeks.flatMap((week) => week.games)) {
		[game.home, game.away].forEach((ctid, side) => {
			of(ctid).points += game.score[side]!;
			of(ctid).games += 1;
		});
		for (const { ctid, stats } of game.lines) {
			of(ctid).pass += (stats.pss ?? 0) + (stats.pssSk ?? 0);
			of(ctid).rush += stats.rus ?? 0;
		}
	}
	return [...lines.values()];
};

const total = (played: Played[], key: string) =>
	played.reduce(
		(sum, { sim }) =>
			sum + [...sim.totals.values()].reduce((s, t) => s + (t[key] ?? 0), 0),
		0,
	);

const ranks = (values: number[]) => {
	const order = values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!);
	const out: number[] = [];
	order.forEach((index, rank) => {
		out[index] = rank;
	});
	return out;
};

const correlation = (a: number[], b: number[]) => {
	const [ma, mb] = [mean(a), mean(b)];
	const cov = mean(a.map((value, i) => (value - ma) * (b[i]! - mb)));
	return cov / (sd(a) * sd(b));
};

const rankCorrelation = (a: number[], b: number[]) =>
	correlation(ranks(a), ranks(b));

// How well a season of one stat orders the players of a position by overall, among those who played a starter's share
const statVsOverall = (
	played: Played[],
	pos: string,
	stat: string,
	volume: string,
) =>
	mean(
		played.map(({ input, sim }) => {
			const rows = input.players
				.filter((p: Player) => p.ratings.at(-1)!.pos === pos)
				.map((p) => ({ p, totals: sim.totals.get(p.pid) }))
				.filter(({ totals }) => (totals?.[volume] ?? 0) >= MIN_STARTER_PLAYS);
			return rankCorrelation(
				rows.map(({ totals }) => totals![stat] ?? 0),
				rows.map(({ p }) => p.ratings.at(-1)!.ovr),
			);
		}),
	);

const measure = (played: Played[]) => {
	const lines = played.flatMap(teamLines);
	const all = games(played);
	const margins = all.map((game) => Math.abs(game.score[0] - game.score[1]));
	const plays = lines.reduce((sum, line) => sum + line.pass + line.rush, 0);
	const points = lines.reduce((sum, line) => sum + line.points, 0);
	const teamGames = lines.reduce((sum, line) => sum + line.games, 0);
	const shares = lines.map((line) => line.pass / (line.pass + line.rush));
	return {
		pointsPerTeamGame: points / teamGames,
		playsPerTeamGame: plays / teamGames,
		pointsPerPlay: points / plays,
		passShare: mean(shares),
		passShareSd: sd(shares),
		margin: mean(margins),
		blowoutShare:
			margins.filter((margin) => margin >= BLOWOUT).length / margins.length,
		completion: total(played, "pssCmp") / total(played, "pss"),
		ties: margins.filter((margin) => margin === 0).length,
		teamScoringSd: sd(lines.map((line) => line.points / line.games)),
		prestigeVsWins: mean(played.map(prestigeVsWins)),
		seconds: played[1]!.seconds,
	};
};

const prestigeVsWins = ({ input, sim }: Played) =>
	correlation(
		input.teams.map((team: CollegeTeam) => team.prestige),
		input.teams.map((team) => sim.records.get(team.ctid)!.won),
	);

// The same games on teams built once, with no injuries, records or totals
const bareEngineSeconds = ({ input, sim }: Played) => {
	const means = positionMeans(input.players);
	const teams = input.teams.map((team) => {
		const players = input.players.filter(
			(p) => p.collegeCareer!.ctid === team.ctid,
		);
		const depth = weekDepth(players.map(toRosterPlayer), []);
		const view = COLLEGE_VIEW;
		const { season } = input;
		return buildEngineTeam({ team, players, depth, season, view, means });
	});
	const started = performance.now();
	sim.schedule.forEach((game, index) =>
		playGame(teams[game.home]!, teams[game.away]!, input.season, index),
	);
	return (performance.now() - started) / 1000;
};

const playSeason = async (season: number): Promise<Played> => {
	const input = await loadSeasonInput(season);
	const started = performance.now();
	const sim = simulateSeason(input, { through: REGULAR_WEEKS });
	return { input, sim, seconds: (performance.now() - started) / 1000 };
};

describe.skipIf(!envFlag("COLLEGE_SIM"))("three college seasons", () => {
	const played: Played[] = [];
	let measured: ReturnType<typeof measure>;
	let bareSeconds = 0;

	beforeAll(async () => {
		await openFakeLeague(LID);
		local.playerBioInfo = await loadNames();
		g.setWithoutSavingToDB(
			"scoutingSeed",
			envInteger("COLLEGE_SIM_SEED") ?? DEFAULT_SEED,
		);
		await buildWorld(START);
		for (let year = 0; year < SEASONS; year++) {
			played.push(await playSeason(START + year));
			await runOffseason(START + year);
		}
		measured = measure(played);
		bareSeconds = bareEngineSeconds(played[1]!);
		const row = (name: string, value: number, target: number | string) => ({
			measure: name,
			college: value.toFixed(3),
			target: typeof target === "number" ? target.toFixed(3) : target,
		});
		console.table([
			row(
				"points per team game",
				measured.pointsPerTeamGame,
				STYLE.pointsPerTeamGame,
			),
			row(
				"plays per team game",
				measured.playsPerTeamGame,
				STYLE.playsPerTeamGame,
			),
			row("points per play", measured.pointsPerPlay, STYLE.pointsPerPlay),
			row("pass share", measured.passShare, STYLE.passShare.mean),
			row("pass share sd", measured.passShareSd, STYLE.passShare.sd),
			row("mean margin", measured.margin, STYLE.margin.mean),
			row(
				"decided by 21 or more",
				measured.blowoutShare,
				STYLE.margin.share21Plus,
			),
			row("team scoring sd", measured.teamScoringSd, STYLE.teamScoringSd),
			row("completion rate", measured.completion, "0.58 to 0.66"),
			row("prestige against wins", measured.prestigeVsWins, "report"),
			row(
				"QB passing yards against overall",
				statVsOverall(played, "QB", "pssYds", "pss"),
				"report",
			),
			row(
				"RB rushing yards against overall",
				statVsOverall(played, "RB", "rusYds", "rus"),
				"report",
			),
			row("second season in seconds", measured.seconds, "report"),
			row("its 780 engine games alone", bareSeconds, "report"),
		]);
	}, TIMEOUT);

	afterAll(() => {
		discardPending();
		closeFakeLeague();
	});

	const within = (value: number, target: number) =>
		assert.closeTo(value, target, RELATIVE * target);

	test("points per team per game", () => {
		within(measured.pointsPerTeamGame, STYLE.pointsPerTeamGame);
	});

	test("scrimmage plays per team per game", () => {
		within(measured.playsPerTeamGame, STYLE.playsPerTeamGame);
	});

	test("points per play", () => {
		within(measured.pointsPerPlay, STYLE.pointsPerPlay);
	});

	test("programs pass on half their plays, and differ from each other", () => {
		assert.closeTo(
			measured.passShare,
			STYLE.passShare.mean,
			PASS_SHARE_TOLERANCE,
		);
		assert.isAtLeast(measured.passShareSd, MIN_PASS_SHARE_SD);
	});

	test("games are as lopsided as college football", () => {
		assert.isAtLeast(measured.margin, MIN_MARGIN);
		assert.isAtLeast(measured.blowoutShare, MIN_BLOWOUT_SHARE);
	});

	test("the completion rate is a college one", () => {
		assert.isAtLeast(measured.completion, MIN_COMPLETION);
		assert.isAtMost(measured.completion, MAX_COMPLETION);
	});

	test("no game is tied", () => {
		assert.strictEqual(measured.ties, 0);
	});

	test("a season adds little to the cost of its engine games", () => {
		assert.isBelow(measured.seconds, (1 + MAX_OVERHEAD) * bareSeconds);
	});
});
