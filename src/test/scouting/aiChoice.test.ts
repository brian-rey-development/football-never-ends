import { assert, beforeEach, describe, test, vi } from "vitest";
import { PHASE } from "../../common/constants.ts";
import { withSeededRandom } from "../helpers.ts";
import { idb } from "../../worker/db/idb.ts";
import * as teamPerception from "../../worker/core/player/teamPerception.ts";
import {
	AI_TID,
	everyone,
	fileAWeek,
	OTHER_AI_TID,
	reportedBy,
	setup,
} from "./aiReportsKit.ts";

const SCRAMBLE_SEED = 77;

describe("what AI teams choose does not depend on the truth", () => {
	beforeEach(() => setup(PHASE.REGULAR_SEASON));

	const choices = async () => {
		await fileAWeek();
		const tids = [AI_TID, OTHER_AI_TID];
		return Promise.all(
			tids.map(async (tid) =>
				(await reportedBy(tid)).map((p) => p.pid).toSorted((a, b) => a - b),
			),
		);
	};

	const scramble = (ratings: boolean) =>
		withSeededRandom(SCRAMBLE_SEED, async () => {
			for (const p of await everyone()) {
				await idb.cache.players.put({
					...p,
					aiScoutingReports: undefined,
					value: Math.random() * 100,
					valueNoPot: Math.random() * 100,
					ratings: ratings
						? [
								{
									...p.ratings[0],
									ovr: Math.random() * 100,
									pot: Math.random() * 100,
								},
								...p.ratings.slice(1),
							]
						: p.ratings,
				});
			}
		});

	test("is the same every time, whatever his value is", async () => {
		const first = await choices();
		await scramble(false);
		assert.deepStrictEqual(await choices(), first);
	});

	test("depends on how unsure a team is and not on the ratings, when the market rates everyone alike", async () => {
		const stub = vi.spyOn(teamPerception, "getConsensusValue");
		stub.mockReturnValue(1);
		try {
			const first = await choices();
			assert.isAbove(stub.mock.calls.length, 0);
			await scramble(true);
			assert.deepStrictEqual(await choices(), first, JSON.stringify(first));
		} finally {
			stub.mockRestore();
		}
	});
});
