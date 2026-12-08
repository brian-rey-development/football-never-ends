import { expect, test } from "vitest";
import { stepLive } from "./core/live.ts";
import { RNG } from "./core/rng.ts";
import { place } from "./core/units.ts";
import { halt } from "./movement/steer.ts";
import { FORMS } from "./data/playbook.ts";
import { ALL_DCALLS, ALL_PLAYS } from "./playcall/book.ts";
import { mkScrim } from "./plays/scrimmage.ts";
import { GOLDEN } from "./testing/golden.ts";
import { replay } from "./testing/replay.ts";

const REPLAY_TIMEOUT_MS = 60_000;
const engine = {
	RNG,
	ALL_PLAYS,
	ALL_DCALLS,
	FORMS,
	mkScrim,
	place,
	halt,
	stepLive,
};

test(
	"replays the recorded snaps",
	() => {
		expect(GOLDEN.map((_, i) => replay(engine, i))).toEqual(GOLDEN);
	},
	REPLAY_TIMEOUT_MS,
);
