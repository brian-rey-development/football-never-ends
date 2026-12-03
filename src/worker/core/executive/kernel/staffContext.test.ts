import "fake-indexeddb/auto";
import { afterEach, assert, beforeEach, test, vi } from "vitest";
import { makeCoach } from "../../../../test/gmFixtures.ts";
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
