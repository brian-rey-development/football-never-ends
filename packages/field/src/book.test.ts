import { expect, test } from "vitest";
import { ALL_PLAYS, FORMS } from "./index.ts";

test("every play uses a formation with eleven spots", () => {
	for (const play of ALL_PLAYS) {
		expect(FORMS[play.form].p).toHaveLength(11);
	}
	expect(new Set(ALL_PLAYS.map((p) => p.id)).size).toBe(ALL_PLAYS.length);
});
