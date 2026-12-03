import "fake-indexeddb/auto";
import { assert, beforeAll, describe, test } from "vitest";
import { NOT_REAL_POSITIONS } from "../../../../common/constants.ts";
import { POSITIONS } from "@fne/football";
import {
	getPlayerPrior,
	SCOUTING_PRIOR_FIRST_AGE,
	SCOUTING_PRIOR_TABLE,
} from "@fne/football/scouting";
import { getEnv, resetG } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import {
	measurePrior,
	PRIOR_LEAGUES,
} from "../../../../test/scouting/priorMeasure.ts";
const GENERATE_TAG = "[scouting-prior]";
const GENERATE_TIMEOUT_MS = 30 * 60 * 1000;

const SEASON = 2030;
const FIRST_AGE_AHEAD = 5;
const MIN_PRIOR_SD = 1;
const MAX_PRIOR_SD = 30;
const UNKNOWN_POSITION = "no such position";
const MIN_LIST_LENGTH = 15;

const draftedIn = (year: number, age: number) => ({
	born: { year: year - age, loc: "" },
	draft: { year },
});

const priorOf = (p: ReturnType<typeof draftedIn>, pos: string) =>
	getPlayerPrior(p, { season: SEASON, pos }, g.get("season"));

const describeScoutingPrior = () => {
	beforeAll(() => {
		resetG();
		g.setWithoutSavingToDB("season", SEASON);
	});

	describe("the scouting prior table", () => {
		const groups = Object.entries(SCOUTING_PRIOR_TABLE.football);

		test("holds a prospect and a pro group for every position and for all of them", () => {
			const names = new Set(groups.map(([name]) => name));
			for (const kind of ["prospect", "pro"]) {
				assert.isTrue(names.has(`${kind}:all`), kind);
			}
			const played = (POSITIONS as string[]).filter(
				(pos) => !NOT_REAL_POSITIONS.has(pos),
			);
			for (const pos of played) {
				for (const kind of ["prospect", "pro"]) {
					assert.isTrue(names.has(`${kind}:${pos}`), `${kind} ${pos}`);
				}
			}
		});

		test("has lists of one length with sensible numbers", () => {
			const length = groups[0]![1].ovrMean.length;
			assert.isAtLeast(length, MIN_LIST_LENGTH);
			for (const [name, series] of groups) {
				for (const list of Object.values(series)) {
					assert.lengthOf(list, length, name);
					assert.isTrue(
						list.every((x) => Number.isFinite(x)),
						name,
					);
				}
				assert.isTrue(
					series.ovrSd.every((x) => x > MIN_PRIOR_SD && x < MAX_PRIOR_SD),
					name,
				);
				assert.isTrue(
					series.potSd.every((x) => x > MIN_PRIOR_SD && x < MAX_PRIOR_SD),
					name,
				);
			}
		});

		test("has no player whose potential is below his ovr on average", () => {
			for (const [name, series] of groups) {
				series.ovrMean.forEach((ovr, i) =>
					assert.isAtLeast(series.potMean[i]! + 1e-9, ovr, `${name} ${i}`),
				);
			}
		});

		test("gives a prospect a higher potential than a pro of the same age", () => {
			const prospect = priorOf(draftedIn(SEASON, 20), "all");
			assert.isAbove(prospect.pot.mean, prospect.ovr.mean);
		});

		test("takes the age a prospect of a later class will be drafted at", () => {
			const later = priorOf(draftedIn(SEASON + 2, 18), "all");
			const now = priorOf(draftedIn(SEASON, 18), "all");
			assert.deepEqual(later, now);
		});

		test("counts a player drafted in an earlier season as a pro and not as a prospect of the same age", () => {
			const born = { year: SEASON - 26, loc: "" };
			const pro = priorOf({ born, draft: { year: SEASON - 3 } }, "all");
			const prospect = priorOf({ born, draft: { year: SEASON } }, "all");
			assert.notDeepEqual(pro, prospect);
		});

		test("keeps the first and the last age for a player outside the table", () => {
			const young = priorOf(draftedIn(SEASON, 3), "all");
			const first = priorOf(draftedIn(SEASON, SCOUTING_PRIOR_FIRST_AGE), "all");
			assert.deepEqual(young, first);
			const old = priorOf(draftedIn(SEASON - 40, 90), "all");
			const oldest = priorOf(draftedIn(SEASON - 40, 60), "all");
			assert.deepEqual(old, oldest);
		});

		test("falls back to every position for one it has no group for", () => {
			const player = draftedIn(SEASON - FIRST_AGE_AHEAD, 27);
			assert.deepEqual(
				priorOf(player, UNKNOWN_POSITION),
				priorOf(player, "all"),
			);
		});
	});

	describe.skipIf(getEnv("GENERATE_SCOUTING_PRIOR") === undefined)(
		"generate the scouting prior table",
		() => {
			test("prints the table", { timeout: GENERATE_TIMEOUT_MS }, async () => {
				const table = await measurePrior(PRIOR_LEAGUES);
				console.log(`${GENERATE_TAG} ${JSON.stringify(table)}`);
			});
		},
	);
};

describeScoutingPrior();
