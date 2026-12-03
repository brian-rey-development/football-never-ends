import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { setScoutingLevels } from "../../../../test/setScoutingLevels.ts";
import { PLAYER } from "../../../../common/constants.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import {
	POT_SHARED_AMPLITUDE,
	getPlayerPrior,
	PUBLIC_TID,
	SCOUTING_CONSTANTS,
} from "@fne/football/scouting";
import { estimateRatings } from "./liveEstimator.ts";
import { getReportPrecision } from "../../../../common/scoutingReports.ts";
import {
	makeScoutingReport,
	resetG,
	saveWorkerState,
	withSeededRandom,
} from "../../../../test/helpers.ts";
import local from "../../../util/local.ts";
import g from "../../../util/g.ts";
import develop from "../../player/develop.ts";
import generate from "../../player/generate.ts";
import genContract from "../../player/genContract.ts";
import {
	getInjuryReport,
	withInjuryReports,
} from "../../player/injuryDrops.ts";
import {
	getKeepOfSd,
	getNoiseVarianceOfSd,
} from "../../../../test/scouting/testKit.ts";
import {
	getConsensusEstimate,
	getConsensusValue,
} from "../../player/teamPerception.ts";
import { last } from "@fne/kernel";
import type { Player } from "../../../../common/types/player.ts";
import { mean } from "../../../../test/harness/stats.ts";

const SEASON = 2016;
const NUM_PLAYERS = 40;
const OVR_MEAN = 48;
const OVR_STD = 11;
const BIG_DROP = 15;
const SEED = 2024;
const TRUE_OVR_DROP = 7;
const TRUE_POT_DROP = 5;
const OUTSIDE_TID = 9;

// The players' latest ratings are from before the season, so a report only counts for them if it was delivered by then
const reportFor = (tid: number, precision: number) => ({
	...makeScoutingReport(tid, precision),
	deliveredSeason: SEASON - 4,
});

const withPotGap = (p: Player, gap: number) => {
	const row = last(p.ratings);
	return { ...row, pot: row.ovr + gap };
};

const makePlayers = () => {
	const players: Player[] = [];
	for (let pid = 0; pid < NUM_PLAYERS; pid++) {
		const p = generate(PLAYER.FREE_AGENT, 26, SEASON - 4, false);
		develop(p, 0);
		players.push({ ...p, pid });
	}
	return players;
};

const sd = (xs: number[]) =>
	Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));

const correlation = (xs: number[], ys: number[]) =>
	mean(xs.map((x, i) => (x - mean(xs)) * (ys[i]! - mean(ys)))) /
	(sd(xs) * sd(ys));

const fit = (xs: number[], ys: number[]) => {
	const sxy = mean(xs.map((x, i) => (x - mean(xs)) * (ys[i]! - mean(ys))));
	const slope = sxy / sd(xs) ** 2;
	const residuals = xs.map(
		(x, i) => ys[i]! - mean(ys) - slope * (x - mean(xs)),
	);
	return { slope, residualSd: Math.sqrt(mean(residuals.map((r) => r * r))) };
};

let restoreState: () => void;

afterAll(() => {
	restoreState();
});

beforeAll(() => {
	restoreState = saveWorkerState();
	resetG();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("lid", 1);
	local.playerOvrMean = OVR_MEAN;
	local.playerOvrStd = OVR_STD;
	setScoutingLevels({ [g.get("userTid")]: DEFAULT_LEVEL });
});

describe("league consensus", () => {
	test("an explicit undefined for intervals keeps the default of none", () => {
		const [p] = makePlayers();
		const estimate = getConsensusEstimate(p!, { intervals: undefined });
		assert.isUndefined(estimate.ovrSd);
	});

	test("does not move with the user's own reports or scouting budget", () => {
		for (const p of makePlayers()) {
			const withReports = {
				...p,
				scoutingReports: [reportFor(g.get("userTid"), getReportPrecision(100))],
			};
			assert.strictEqual(getConsensusValue(p), getConsensusValue(withReports));
		}
	});

	test("is not the true value, which is what a contract ask would leak", () => {
		const players = makePlayers();
		const same = players.filter((p) => getConsensusValue(p) === p.value);
		assert.isBelow(same.length, NUM_PLAYERS / 2);
	});

	test("is the true value in god mode", () => {
		g.setWithoutSavingToDB("godMode", true);
		try {
			for (const p of makePlayers()) {
				assert.strictEqual(getConsensusValue(p), p.value);
			}
		} finally {
			g.setWithoutSavingToDB("godMode", false);
		}
	});

	test("contract asks follow the consensus value", () => {
		const [p] = makePlayers();
		const contract = genContract(p!, false, true);
		const lookalike = { ...p!, value: p!.value + BIG_DROP };
		assert.strictEqual(
			genContract(lookalike, false, true).amount,
			contract.amount,
		);
	});
});

describe("market view of potential", () => {
	const NUM_DRAWS = 3000;
	const SD_TOLERANCE = 0.2;
	const NESTING_TOLERANCE = 0.05;
	const POT_GAP = 25;
	const NUM_UNSCOUTED = 50;
	const POOLED_RATING = "tha";
	const TRUE_RATING = 50;
	const OPTIONS = { ovrs: false, intervals: false };
	const AI_OPTIONS = { ...OPTIONS, purpose: "ai" } as const;
	const PERSISTENCE_TOLERANCE = 0.05;

	const draws = async () => {
		const [base] = await withSeededRandom(SEED, makePlayers);
		const row = withPotGap(base!, POT_GAP);
		const userReports = [reportFor(g.get("userTid"), getReportPrecision(100))];
		const priorSd = getPlayerPrior(base!, row, g.get("season")).pot.sd;
		return Array.from({ length: NUM_DRAWS }, (_, pid) => {
			const p = {
				...base!,
				ratings: [row],
				pid,
				scoutingReports: userReports,
			} as unknown as Player;
			const market = getConsensusEstimate(p, { intervals: true });
			const user = estimateRatings(p, row, g.get("userTid"), DEFAULT_LEVEL, {
				purpose: "display",
				ovrs: false,
			});
			return {
				marketError: market.pot - row.pot,
				marketSd: market.potSd!,
				userError: user.pot - row.pot,
				userSd: user.potSd!,
				priorSd,
			};
		});
	};

	test("is a noisy public estimate, never the truth, with the public sd", async () => {
		const rows = await draws();
		const marketSd = rows[0]!.marketSd;
		const errors = rows.map((r) => r.marketError);
		const mean = errors.reduce((a, b) => a + b, 0) / errors.length;
		const sd = Math.sqrt(
			errors.reduce((a, b) => a + (b - mean) ** 2, 0) / errors.length,
		);
		assert.isAbove(errors.filter((e) => e !== 0).length, 0.8 * NUM_DRAWS);

		// The error of one player's estimate has the spread of the reading's error, which the estimate keeps a share of, and its sd is what is left after the share that was not kept
		const keep = getKeepOfSd(rows[0]!.priorSd, marketSd);
		assert.closeTo(sd / marketSd, Math.sqrt(keep), SD_TOLERANCE);
	});

	test("is nested with the user's error, which is the public error plus what the user's reports add", async () => {
		const rows = await draws();
		const m = rows.map((r) => r.marketError);
		const u = rows.map((r) => r.userError);
		const covariance = mean(m.map((x, i) => x * u[i]!)) - mean(m) * mean(u);
		const correlation =
			covariance /
			Math.sqrt(
				(mean(m.map((x) => x * x)) - mean(m) ** 2) *
					(mean(u.map((x) => x * x)) - mean(u) ** 2),
			);
		const noise = (key: "userSd" | "marketSd") =>
			mean(rows.map((r) => getNoiseVarianceOfSd(r.priorSd, r[key])));
		const expected = Math.sqrt(noise("userSd") / noise("marketSd"));
		assert.closeTo(correlation, expected, NESTING_TOLERANCE);
	});

	test("an unscouted user sees exactly the market view", () => {
		const [base] = makePlayers();
		const row = last(base!.ratings);
		for (let pid = 0; pid < NUM_UNSCOUTED; pid++) {
			const p = { ...base!, pid } as Player;
			const market = getConsensusEstimate(p, { intervals: true });
			const user = estimateRatings(p, row, g.get("userTid"), DEFAULT_LEVEL, {
				purpose: "display",
			});
			assert.deepStrictEqual(user.ratings, market.ratings);
		}
	});

	test("a user with a worse scouting budget than the public still sees at least the market view", () => {
		const [base] = makePlayers();
		const row = last(base!.ratings);
		const p = { ...base!, pid: 1 } as Player;
		const market = getConsensusEstimate(p, { intervals: true });
		const user = estimateRatings(p, row, g.get("userTid"), 1, {
			purpose: "display",
		});
		assert.deepStrictEqual(user.ratings, market.ratings);
		assert.deepStrictEqual(user.sds, market.sds);
	});

	test("a user with more precision never gets a wider pot interval than the market", async () => {
		const [base] = await withSeededRandom(SEED, makePlayers);
		const row = withPotGap(base!, POT_GAP);
		for (const reports of [0, 1, 3]) {
			for (const level of [1, DEFAULT_LEVEL, 100]) {
				const userReports = Array.from({ length: reports }, () =>
					reportFor(g.get("userTid"), getReportPrecision(DEFAULT_LEVEL)),
				);
				for (let pid = 0; pid < NUM_UNSCOUTED; pid++) {
					const p = {
						...base!,
						ratings: [row],
						pid,
						scoutingReports: userReports,
					} as unknown as Player;
					const market = getConsensusEstimate(p, { intervals: true });
					const user = estimateRatings(p, row, g.get("userTid"), level, {
						purpose: "display",
						ovrs: false,
					});
					if (user.potVisible) {
						assert.isAtMost(user.potSd!, market.potSd!);
					}
				}
			}
		}
	});

	test("pooling the user's and the market's reading of a rating can't beat the user's own", async () => {
		const [base] = await withSeededRandom(SEED, makePlayers);
		const row = { ...last(base!.ratings), [POOLED_RATING]: TRUE_RATING };
		const reports = [
			reportFor(g.get("userTid"), getReportPrecision(DEFAULT_LEVEL)),
		];
		let userSquares = 0;
		let pooledSquares = 0;
		for (let pid = 0; pid < NUM_DRAWS; pid++) {
			const p = { ...base!, pid, scoutingReports: reports } as Player;
			const market = estimateRatings(p, row, PUBLIC_TID, DEFAULT_LEVEL, {
				...OPTIONS,
				purpose: "display",
			});
			const user = estimateRatings(p, row, g.get("userTid"), DEFAULT_LEVEL, {
				...OPTIONS,
				purpose: "display",
			});
			const userPrecision = 1 / user.sds[POOLED_RATING]! ** 2;
			const marketPrecision = 1 / market.sds[POOLED_RATING]! ** 2;
			const weight = userPrecision / (userPrecision + marketPrecision);
			const pooled =
				weight * user.ratings[POOLED_RATING]! +
				(1 - weight) * market.ratings[POOLED_RATING]!;
			userSquares += (user.ratings[POOLED_RATING]! - TRUE_RATING) ** 2;
			pooledSquares += (pooled - TRUE_RATING) ** 2;
		}
		assert.isAbove(pooledSquares, userSquares);
	});

	test("the change in a potential between two seasons is attenuated like the change in a rating", async () => {
		const [base] = await withSeededRandom(SEED, makePlayers);
		const now = { ...withPotGap(base!, POT_GAP), [POOLED_RATING]: TRUE_RATING };
		const before = { ...now, season: now.season - 1 };
		const potErrors: number[][] = [[], []];
		const ratingErrors: number[][] = [[], []];
		const variances: number[] = [];
		for (let pid = 0; pid < NUM_DRAWS; pid++) {
			const p = { ...base!, ratings: [before, now], pid } as unknown as Player;
			for (const [i, row] of [before, now].entries()) {
				const est = estimateRatings(p, row, PUBLIC_TID, DEFAULT_LEVEL, {
					...AI_OPTIONS,
					purpose: "display",
				});
				potErrors[i]!.push(est.pot - now.pot);
				ratingErrors[i]!.push(est.ratings[POOLED_RATING]! - TRUE_RATING);
				if (pid === 0) {
					variances.push(est.sds[POOLED_RATING]! ** 2);
				}
			}
		}
		const expected =
			SCOUTING_CONSTANTS.RHO ** 2 *
			Math.sqrt(Math.min(...variances) / Math.max(...variances));
		const potCorrelation = correlation(potErrors[0]!, potErrors[1]!);
		const ratingCorrelation = correlation(ratingErrors[0]!, ratingErrors[1]!);
		assert.closeTo(ratingCorrelation, expected, PERSISTENCE_TOLERANCE);
		assert.closeTo(potCorrelation, ratingCorrelation, PERSISTENCE_TOLERANCE);
	});
});

describe("the gap between potential and ovr", () => {
	const NUM_YOUNG = 4000;
	const MIN_GAP = 15;
	const GAP_SPREAD = 25;
	const SLOPE_TOLERANCE = 0.1;
	const SD_TOLERANCE = 0.1;
	const MAX_CORRELATION = 0.06;

	const collect = async (view: "user" | "market") => {
		const [base] = await withSeededRandom(SEED, makePlayers);
		const gaps: number[] = [];
		const differences: number[] = [];
		const potEstimates: number[] = [];
		const potTruths: number[] = [];
		const ovrEstimates: number[] = [];
		for (let pid = 0; pid < NUM_YOUNG; pid++) {
			const gap = MIN_GAP + (pid % GAP_SPREAD);
			const row = withPotGap(base!, gap);
			const p = { ...base!, ratings: [row], pid } as unknown as Player;
			const market = getConsensusEstimate(p);
			const ovrSide =
				view === "market"
					? market
					: estimateRatings(p, row, g.get("userTid"), DEFAULT_LEVEL, {
							purpose: "display",
							ovrs: false,
						});
			assert.isTrue(market.potVisible);
			assert.strictEqual(ovrSide.potVisible, view === "market");
			gaps.push(gap);
			differences.push(market.pot - ovrSide.ovr);
			potEstimates.push(market.pot);
			potTruths.push(row.pot);
			ovrEstimates.push(ovrSide.ovr);
		}
		return { gaps, differences, potEstimates, potTruths, ovrEstimates };
	};

	// What an estimate has that does not come from the truth: the estimate less the share of the truth it follows, which is the error the reading had
	const noiseOf = (truths: number[], estimates: number[]) => {
		const { slope } = fit(truths, estimates);
		return estimates.map(
			(estimate, i) =>
				estimate - mean(estimates) - slope * (truths[i]! - mean(truths)),
		);
	};

	const assertHidesTheGap = async (view: "user" | "market") => {
		const { gaps, differences, potEstimates, potTruths, ovrEstimates } =
			await collect(view);
		const { slope, residualSd } = fit(gaps, differences);
		const potNoise = noiseOf(potTruths, potEstimates);
		const ovrNoise = ovrEstimates.map((ovr) => ovr - mean(ovrEstimates));
		const independent = Math.hypot(sd(potNoise), sd(ovrNoise));
		console.info(
			`${view} pot gap residual sd ${residualSd.toFixed(2)}, ovr noise sd ${sd(ovrNoise).toFixed(2)}, pot noise sd ${sd(potNoise).toFixed(2)}, correlation ${correlation(potNoise, ovrNoise).toFixed(3)}`,
		);

		// The estimate of the gap follows the true one by the share the potential reading is kept
		const [base] = await withSeededRandom(SEED, makePlayers);
		const row = withPotGap(base!, MIN_GAP);
		const market = getConsensusEstimate(
			{ ...base!, ratings: [row], pid: 0 } as unknown as Player,
			{ intervals: true },
		);
		const keep = getKeepOfSd(
			getPlayerPrior(base!, row, g.get("season")).pot.sd,
			market.potSd!,
		);
		assert.closeTo(slope, keep, SLOPE_TOLERANCE);
		assert.closeTo(residualSd / independent, 1, SD_TOLERANCE);
		assert.isAbove(residualSd, Math.max(sd(potNoise), sd(ovrNoise)));
		assert.isBelow(Math.abs(correlation(potNoise, ovrNoise)), MAX_CORRELATION);
	};

	test("the market's pot minus the user's ovr does not give an unscouted young player's true gap", () =>
		assertHidesTheGap("user"));

	test("the market's pot minus the market's ovr does not give the true gap either", () =>
		assertHidesTheGap("market"));
});

describe("position potentials", () => {
	const NUM_DRAWS = 3000;
	const TRUE_QB_POT = 85;
	const TRUE_RB_POT = 70;
	const REPORTS = 3;
	const SHARE_TOLERANCE = 0.06;
	const MAX_EXACT_SHARE = 0.2;
	const MIN_SPREAD = 0.8;

	test("the difference between two position potentials of a scouted outsider is not the true difference", async () => {
		const [base] = await withSeededRandom(SEED, makePlayers);
		const baseRow = last(base!.ratings);
		const row = {
			...baseRow,
			pots: { ...baseRow.pots, QB: TRUE_QB_POT, RB: TRUE_RB_POT },
		};
		const reports = Array.from({ length: REPORTS }, () =>
			reportFor(g.get("userTid"), getReportPrecision(DEFAULT_LEVEL)),
		);
		const qbErrors: number[] = [];
		const rbErrors: number[] = [];
		let potSd = 0;
		for (let pid = 0; pid < NUM_DRAWS; pid++) {
			const p = {
				...base!,
				ratings: [row],
				pid,
				tid: g.get("userTid") + 1,
				scoutingReports: reports,
			} as unknown as Player;
			const est = estimateRatings(p, row, g.get("userTid"), DEFAULT_LEVEL, {
				purpose: "display",
			});
			potSd = est.potSd!;
			qbErrors.push(est.pots!.QB! - TRUE_QB_POT);
			rbErrors.push(est.pots!.RB! - TRUE_RB_POT);
		}
		const differences = qbErrors.map((e, i) => e - rbErrors[i]!);
		const exact = differences.filter((d) => d === 0).length / NUM_DRAWS;
		const share = POT_SHARED_AMPLITUDE ** 2;
		assert.isBelow(exact, MAX_EXACT_SHARE);
		assert.isAbove(
			sd(differences),
			MIN_SPREAD * Math.sqrt(2 * (1 - share)) * potSd,
		);
		assert.closeTo(correlation(qbErrors, rbErrors), share, SHARE_TOLERANCE);
	});
});

describe("the estimate without position potentials", () => {
	test("keeps ovr, pot and the position ovrs of the estimate with them", () => {
		const reports = [
			reportFor(g.get("userTid"), getReportPrecision(DEFAULT_LEVEL)),
		];
		for (const base of makePlayers().slice(0, 10)) {
			const p = { ...base, scoutingReports: reports };
			const row = last(p.ratings);
			const options = { intervals: false };
			const full = estimateRatings(p, row, g.get("userTid"), DEFAULT_LEVEL, {
				...options,
				purpose: "display",
			});
			const lean = estimateRatings(p, row, g.get("userTid"), DEFAULT_LEVEL, {
				purpose: "display",
				...options,
				pots: false,
			});
			assert.isUndefined(lean.pots);
			assert.isDefined(full.pots);
			assert.strictEqual(lean.pot, full.pot);
			assert.deepStrictEqual(lean.ovrs, full.ovrs);
		}
	});
});

describe("a player's own position", () => {
	test("has the same potential in pot and in pots", () => {
		const reports = [
			reportFor(g.get("userTid"), getReportPrecision(DEFAULT_LEVEL)),
		];
		for (const base of makePlayers()) {
			const p = { ...base, scoutingReports: reports };
			const row = last(p.ratings);
			const est = estimateRatings(p, row, g.get("userTid"), DEFAULT_LEVEL, {
				purpose: "display",
			});
			assert.isTrue(est.potVisible);
			assert.strictEqual(est.pot, est.pots![row.pos]);
			assert.strictEqual(est.ovr, est.ovrs![row.pos]);
		}
	});
});

describe("injury reports", () => {
	const makeInjured = (tid: number, games: number) => {
		const [p] = makePlayers();
		const before = last(p!.ratings);
		const after = {
			...before,
			ovr: before.ovr - 3,
			pot: before.pot - 2,
			injuryIndex: 0,
		};
		return {
			...p!,
			tid,
			ratings: [...p!.ratings, after],
			injuries: [
				{
					type: "Test",
					season: SEASON,
					games,
					ovrDrop: TRUE_OVR_DROP,
					potDrop: TRUE_POT_DROP,
				},
			],
		} as Player;
	};

	test("show an outside player's severity and never his true drop", () => {
		const injured = makeInjured(OUTSIDE_TID, 5);
		const report = getInjuryReport(injured, 0, g.get("userTid"));
		assert.isUndefined(report.ovrDrop);
		assert.isUndefined(report.potDrop);
		assert.isString(report.severity);
	});

	test("never put the true drop in what a view receives for an outside player", () => {
		const injured = makeInjured(OUTSIDE_TID, 5);
		for (const injury of withInjuryReports(injured, g.get("userTid"))) {
			assert.notStrictEqual(injury.ovrDrop, TRUE_OVR_DROP);
			assert.notStrictEqual(injury.potDrop, TRUE_POT_DROP);
		}
	});

	test("show the exact drop for the user's own player", () => {
		const injured = makeInjured(g.get("userTid"), 5);
		const report = getInjuryReport(injured, 0, g.get("userTid"));
		assert.strictEqual(report.ovrDrop, TRUE_OVR_DROP);
		assert.strictEqual(report.potDrop, TRUE_POT_DROP);
	});

	test("are exact in god mode", () => {
		g.setWithoutSavingToDB("godMode", true);
		try {
			const injured = makeInjured(OUTSIDE_TID, 5);
			const report = getInjuryReport(injured, 0, g.get("userTid"));
			assert.strictEqual(report.ovrDrop, TRUE_OVR_DROP);
			assert.strictEqual(report.potDrop, TRUE_POT_DROP);
		} finally {
			g.setWithoutSavingToDB("godMode", false);
		}
	});
});
