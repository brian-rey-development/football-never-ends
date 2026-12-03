import { afterAll, expect, test } from "vitest";
import { mockIDBLeague, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { close } from "./close.ts";

// Test files share a worker, so a mock league left behind by one file is the open league when the next file creates a real one
test("a league opened with the test mock can be closed", async () => {
	resetG();
	g.setWithoutSavingToDB("lid", 1);
	idb.league = mockIDBLeague();
	await expect(close()).resolves.toBeUndefined();
});

afterAll(() => {
	idb.league = undefined as never;
	resetG();
});
