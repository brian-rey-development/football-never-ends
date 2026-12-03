import { afterAll, describe, test } from "vitest";
import { cleanup } from "./smoke-helpers.ts";
import {
	isSimProfileEnabled,
	runSimProfile,
	SIM_PROFILE_TIMEOUT_MS,
} from "./simProfile.ts";

// Run with PROFILE_SIM=1, see tools/profile/README.md
describe.skipIf(!isSimProfileEnabled)("sim profile", () => {
	test("football", { timeout: SIM_PROFILE_TIMEOUT_MS }, runSimProfile);
	afterAll(cleanup);
});
