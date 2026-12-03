import { assert, test } from "vitest";
import {
	FIRST_LEAGUE_DATABASE_VERSION,
	LEAGUE_DATABASE_VERSION,
} from "../../../common/constants.ts";
import { MIGRATIONS } from "./index.ts";

test("the migrations run oldest first and end at the version a new league is created with", () => {
	const versions = MIGRATIONS.map(({ version }) => version);
	assert.deepStrictEqual(
		versions,
		[...new Set(versions)].sort((a, b) => a - b),
	);
	assert.isTrue(versions.every((v) => v > FIRST_LEAGUE_DATABASE_VERSION));
	assert.strictEqual(
		versions.at(-1) ?? FIRST_LEAGUE_DATABASE_VERSION,
		LEAGUE_DATABASE_VERSION,
	);
});
