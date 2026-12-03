import { getRuleState, timePhaseOf } from "@fne/football/sim";
import { describe, test } from "vitest";
import { GameSim } from "@fne/football/sim";
import g from "../../worker/util/g.ts";
import { compare } from "../../../analysis/calibration-football/compare.ts";
import { compute } from "../../../analysis/calibration-football/metrics.ts";
import { parseTargets } from "../../../analysis/calibration-football/targets.ts";
import type { FourthDown } from "../../../analysis/calibration-football/types.ts";
import { renderTextReport } from "../../../analysis/calibration-football/report.ts";
import {
	correlationInterval,
	sdInterval,
	summarizeSpread,
	type TeamSeason,
} from "../../../analysis/calibration-football/teamAggressiveness.ts";
import { genLeagueTwoTeams, initGameSim } from "./gameSimTestUtils.ts";
import {
	extractSnaps,
	type TeamSlot,
} from "../../../analysis/calibration-football/sim/calibrationPlays.ts";
import {
	lookupFourthDownRates,
	forcedPlay,
	needsTouchdown,
	shouldNeverPunt,
	shiftLogOdds,
	teamGoTendency,
} from "@fne/football/sim";

// Run with CALIBRATE_TEAMS=1 (optionally CALIBRATE_TEAM_SEASONS=300) pnpm exec vitest --run --project football --reporter=verbose fourthDownTeams
// Simulates one 17 game season per set for the two roster teams, changing the season so each set draws fresh team tendencies, which the main calibration bench cannot do because it replays one fixed (league, team, season) draw

const DEFAULT_SEASONS = 96;
const GAMES_PER_SEASON = 17;
const FIRST_SEASON = 2000;
const TEAMS_PER_GAME = 2;
const TEST_TIMEOUT_MS = 60 * 60 * 1000;
const ANALYSIS_DIR = "../../../analysis/calibration-football/";
const TARGETS_URL = new URL(`${ANALYSIS_DIR}targets.json`, import.meta.url);
const FOURTH_DOWN_REPORT_START = "4th down Go for it share";

type NodeFs = {
	readFile(path: URL, encoding: "utf8"): Promise<string>;
};

const env = (
	globalThis as { process?: { env: Record<string, string | undefined> } }
).process?.env;

const slotFor = (side: number, season: number, game: number): TeamSlot => ({
	block: 0,
	tracked: false,
	teamGame: `${season}:${game}:${side}`,
	team: `${season}:${side}`,
});

const getSeasons = () => {
	const raw = env?.["CALIBRATE_TEAM_SEASONS"];
	const seasons = raw === undefined ? DEFAULT_SEASONS : Number(raw);
	if (!Number.isInteger(seasons) || seasons <= 1) {
		throw new Error(
			`CALIBRATE_TEAM_SEASONS must be an integer above 1, got "${raw}"`,
		);
	}
	return seasons;
};

const loadFs = async (): Promise<NodeFs> => {
	// @ts-expect-error The web tsconfig does not include Node types
	const fs = await import("node:fs/promises");
	return fs as NodeFs;
};

type Decision = {
	tid: number;
	season: number;
	expected: number;
	tendency: number;
	go: boolean;
	forced: boolean;
	needsTouchdown: boolean;
};

type Trailing = { game: number; teamGames: Set<string>; plays: number };

const GO_TYPES = new Set(["pass", "run"]);
const KICK_TYPES = new Set(["punt", "fieldGoal", "fieldGoalLate"]);

const toDecision = (sim: GameSim, playType: string): Decision | undefined => {
	const isGo = GO_TYPES.has(playType);
	if (sim.field.down !== 4 || !(isGo || KICK_TYPES.has(playType))) {
		return undefined;
	}
	const quarter = sim.team[0].stat.ptsQtrs.length;
	const scoreDiff =
		sim.team[sim.field.o].stat.pts - sim.team[sim.field.d].stat.pts;
	const yardsToGoal = 100 - sim.field.scrimmage;
	const ruleState = getRuleState(sim, quarter, -scoreDiff);
	const forced =
		forcedPlay(ruleState) !== undefined || shouldNeverPunt(ruleState);
	const phase = timePhaseOf(sim, quarter);
	const expected = lookupFourthDownRates({
		toGo: sim.field.toGo,
		yardsToGoal,
		scoreDiff,
		phase,
	}).go;
	const tid = sim.team[sim.field.o].id;
	const season = g.get("season");
	return {
		tid,
		season,
		expected,
		tendency: teamGoTendency({ lid: g.get("lid"), tid, season }),
		go: isGo,
		forced,
		needsTouchdown: needsTouchdown(ruleState),
	};
};

const noteTrailing = (sim: GameSim, trailing: Trailing) => {
	const quarter = sim.team[0].stat.ptsQtrs.length;
	for (const t of [0, 1] as const) {
		const other = t === 0 ? 1 : 0;
		const ptsDown = sim.team[other].stat.pts - sim.team[t].stat.pts;
		if (needsTouchdown(getRuleState(sim, quarter, ptsDown))) {
			trailing.teamGames.add(`${trailing.game}/${t}`);
		}
	}
};

const recordDecisions = (decisions: Decision[], trailing: Trailing) => {
	const original = GameSim.prototype.getPlayType;
	GameSim.prototype.getPlayType = function (this: GameSim) {
		noteTrailing(this, trailing);
		const playType = original.call(this);
		const quarter = this.team[0].stat.ptsQtrs.length;
		const ptsDown =
			this.team[this.field.d].stat.pts - this.team[this.field.o].stat.pts;
		const isScrimmagePlay = GO_TYPES.has(playType) || KICK_TYPES.has(playType);
		if (
			isScrimmagePlay &&
			needsTouchdown(getRuleState(this, quarter, ptsDown))
		) {
			trailing.plays += 1;
		}
		const decision = toDecision(this, playType);
		if (decision) {
			decisions.push(decision);
		}
		return playType;
	};
	return () => {
		GameSim.prototype.getPlayType = original;
	};
};

const toTeamSeasons = (
	decisions: Decision[],
	includeTendency: boolean,
): TeamSeason[] => {
	const groups = new Map<
		string,
		{ team: string; season: number; expected: number[]; goes: number }
	>();
	for (const d of decisions.filter((x) => !x.forced)) {
		const key = `${d.tid}/${d.season}`;
		const group = groups.get(key) ?? {
			team: String(d.tid),
			season: d.season,
			expected: [],
			goes: 0,
		};
		group.expected.push(
			includeTendency ? shiftLogOdds(d.expected, d.tendency) : d.expected,
		);
		group.goes += d.go ? 1 : 0;
		groups.set(key, group);
	}
	return [...groups.values()];
};

const describeSpread = (label: string, teamSeasons: TeamSeason[]) => {
	const spread = summarizeSpread(teamSeasons);
	const sd = sdInterval(spread.observedSd, spread.teamSeasons);
	const r = correlationInterval(spread.observedLagCorrelation, spread.lagPairs);
	return `${label}: ${spread.teamSeasons} team seasons, observed SD ${spread.observedSd.toFixed(3)} (95% ${sd.low.toFixed(3)} to ${sd.high.toFixed(3)}), noise SD ${spread.noiseSd.toFixed(3)}, true SD ${spread.trueSd.toFixed(3)}, next season r ${spread.observedLagCorrelation.toFixed(3)} (95% ${r.low.toFixed(3)} to ${r.high.toFixed(3)}, ${spread.lagPairs} pairs)`;
};

describe.skipIf(!env?.["CALIBRATE_TEAMS"])(
	"fourth down team aggressiveness",
	() => {
		test(
			"simulated team seasons spread like the NFL",
			{ timeout: TEST_TIMEOUT_MS },
			async () => {
				const fs = await loadFs();
				const targets = parseTargets(
					JSON.parse(await fs.readFile(TARGETS_URL, "utf8")),
				);
				const seasons = getSeasons();
				const decisions: Decision[] = [];
				const fourthDowns: FourthDown[] = [];
				const trailing: Trailing = { game: 0, teamGames: new Set(), plays: 0 };
				const restore = recordDecisions(decisions, trailing);
				try {
					for (let season = 0; season < seasons; season += 1) {
						await genLeagueTwoTeams();
						for (let i = 0; i < GAMES_PER_SEASON; i += 1) {
							trailing.game += 1;
							const sim = await initGameSim(true);
							const rosterSeason = g.get("season");
							g.setWithoutSavingToDB("season", FIRST_SEASON + season);
							let result: ReturnType<typeof sim.run>;
							try {
								result = sim.run();
							} finally {
								g.setWithoutSavingToDB("season", rosterSeason);
							}
							fourthDowns.push(
								...extractSnaps(result.playByPlay ?? [], {
									setIndex: season,
									slots: [slotFor(0, season, i), slotFor(1, season, i)],
								}).fourthDowns,
							);
						}
					}
				} finally {
					restore();
				}
				const games = seasons * GAMES_PER_SEASON;
				const comparisons = compare(
					compute({
						plays: [],
						fourthDowns,
						games: [],
						nullifiedSnaps: 0,
						twoPoints: [],
						snapLog: [],
						gameIds: [],
					}),
					targets,
				);
				const report = renderTextReport({
					comparisons,
					ratingLinks: [],
					simOnly: [],
				});
				console.log(
					`\n${report.slice(report.indexOf(FOURTH_DOWN_REPORT_START))}\n`,
				);
				const forcedShare =
					decisions.filter((d) => d.forced).length / decisions.length;
				console.log(
					`Share of fourth downs in a rule forced spot: ${(100 * forcedShare).toFixed(1)}%`,
				);
				const teamGames = games * TEAMS_PER_GAME;
				const needTouchdownDowns = decisions.filter((d) => d.needsTouchdown);
				console.log(
					`Fourth downs per team game: ${(decisions.length / teamGames).toFixed(2)}`,
				);
				console.log(
					`Team games trailing by more than 3 with the final window left: ${((100 * trailing.teamGames.size) / teamGames).toFixed(1)}%`,
				);
				console.log(
					`Fourth downs in a needs-a-touchdown spot per such team game: ${(needTouchdownDowns.length / trailing.teamGames.size).toFixed(2)}`,
				);
				console.log(
					`Scrimmage plays in a needs-a-touchdown spot per such team game: ${(trailing.plays / trailing.teamGames.size).toFixed(2)}`,
				);
				console.log(
					`Share of fourth downs in a needs-a-touchdown spot: ${((100 * needTouchdownDowns.length) / decisions.length).toFixed(1)}%`,
				);
				console.log(
					describeSpread(
						"Sim, roster shifts and drawn tendency together",
						toTeamSeasons(decisions, false),
					),
				);
				console.log(
					describeSpread(
						"Sim with the drawn tendency removed from the expected go (roster shifts only, measures ROSTER_GO_SD)",
						toTeamSeasons(decisions, true),
					),
				);
			},
		);
	},
);
