import "fake-indexeddb/auto";
import { afterEach, assert, beforeEach, test, vi } from "vitest";
import type { Executive } from "../../../../common/executiveTypes.ts";
import { coordinatorsOf, makeCoach } from "../../../../test/gmFixtures.ts";
import { resetCache, resetG } from "../../../../test/helpers.ts";
import { idb } from "../../../db/idb.ts";
import { resetExecutiveState } from "../hooks/resetExecutiveState.ts";
import { loadStaffContext } from "./staffContext.ts";
import { setTraitMode } from "./traitMode.ts";

const TID = 3;

beforeEach(async () => {
	resetG();
	resetExecutiveState();
	await resetCache({});
});

afterEach(() => {
	setTraitMode("drawn");
	vi.restoreAllMocks();
	resetExecutiveState();
});

test("a failed read is not kept, the next call reads the store again", async () => {
	const logged = vi.spyOn(console, "error").mockImplementation(() => {});
	const getAll = vi
		.spyOn(idb.cache.executives, "getAll")
		.mockRejectedValueOnce(new Error("down"));
	const failed = await loadStaffContext();
	assert.isUndefined(failed.forTeam(TID).coach);
	assert.strictEqual(logged.mock.calls.length, 1);

	const coach = makeCoach(1, TID);
	getAll.mockResolvedValueOnce([coach]);
	const recovered = await loadStaffContext();
	assert.strictEqual(recovered.forTeam(TID).coach?.eid, coach.eid);
});

const HEAD = {
	...makeCoach(1, TID),
	scheme: { offense: "airRaid", defense: "threeFour" },
} as const;
const [ownOc, ownDc] = coordinatorsOf(HEAD);
const OC = { ...ownOc!, scheme: "powerRun" } as Executive;
const DC = { ...ownDc!, scheme: "nickel" } as Executive;

const schemeWith = async (people: Executive[]) => {
	resetExecutiveState();
	await resetCache({ executives: people });
	return (await loadStaffContext()).forTeam(TID).scheme;
};

test.each([
	["both coordinators", [HEAD, OC, DC], "powerRun", "nickel"],
	["no OC", [HEAD, DC], "airRaid", "nickel"],
	["no DC", [HEAD, OC], "powerRun", "threeFour"],
	["neither coordinator", [HEAD], "airRaid", "threeFour"],
])(
	"with %s, a side without a coordinator runs the head coach's scheme",
	async (_, people, offense, defense) => {
		assert.deepStrictEqual(await schemeWith(people), { offense, defense });
	},
);

test("coordinators without a head coach set no scheme", async () => {
	assert.isUndefined(await schemeWith([OC, DC]));
});
