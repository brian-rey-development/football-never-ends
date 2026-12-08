import { expect, test } from "vitest";
import { FORMS } from "../data/playbook.ts";
import { ALL_DCALLS, ALL_PLAYS } from "../playcall/book.ts";
import { DEFENSE, OFFENSE, testSetup } from "../testing/setup.ts";
import { resolveSnap } from "./resolve.ts";
import type { SnapOutcome, SnapSetup } from "./types.ts";

const TIMEOUT_MS = 60_000;
const FRAME_VALUES = 7;
const GOAL = 50;
const FLOAT_SLACK = 0.001;
const FALL_YARDS = 1.5;
const SPOTS = [1, 3, 25, 97, 99];

const snaps = (count: number, over: Partial<SnapSetup> = {}) =>
	Array.from({ length: count }, (_, seed) => {
		const setup = testSetup({
			seed,
			play: ALL_PLAYS[seed % ALL_PLAYS.length]!.id,
			coverage: ALL_DCALLS[seed % ALL_DCALLS.length]!.id,
			yardLine: SPOTS[seed % SPOTS.length]!,
			toGo: 1,
			...over,
		});
		return { setup, out: resolveSnap(setup) };
	});

const carrierX = (out: SnapOutcome) => {
	const last = out.frames.at(-1)!;
	return last.c < 0 ? undefined : last.f[last.c * FRAME_VALUES]!;
};

const ownBall = (out: SnapOutcome) =>
	out.carrier !== undefined && out.kind !== "interception";

test(
	"the last frame shows the score the snap books",
	() => {
		for (const { out, setup } of snaps(4000)) {
			if (!ownBall(out)) {
				continue;
			}
			const x = carrierX(out)!;
			expect(out.end === "touchdown", `td ${setup.seed}`).toBe(
				x >= GOAL - FLOAT_SLACK,
			);
			expect(out.end === "safety", `safety ${setup.seed}`).toBe(
				x <= -GOAL + FLOAT_SLACK,
			);
			expect(out.end === "touchdown" && out.tacklers.length > 0).toBe(false);
		}
	},
	TIMEOUT_MS,
);

test(
	"a carrier told to go down is booked where the frames leave him",
	() => {
		for (const { out, setup } of snaps(1500, { yardLine: 25, goDownAt: 3 })) {
			if (ownBall(out)) {
				const shown = carrierX(out)! - (25 - GOAL);
				expect(Math.abs(out.yards - shown), `seed ${setup.seed}`).toBeLessThan(
					FALL_YARDS,
				);
			}
		}
	},
	TIMEOUT_MS,
);

test(
	"an interception downed in the end zone is a touchback",
	() => {
		const picks = snaps(6000, { yardLine: 95 }).filter(
			({ out }) => out.kind === "interception" && out.end !== "touchdown",
		);
		const inZone = ({ out }: (typeof picks)[number]) =>
			carrierX(out)! >= GOAL - FLOAT_SLACK;
		expect(picks.filter(inZone).length).toBeGreaterThan(0);
		for (const pick of picks) {
			expect(pick.out.end === "touchback").toBe(inZone(pick));
		}
	},
	TIMEOUT_MS,
);

test.each([0.31, Number.NaN])("the seed %s is refused", (seed) => {
	expect(() => resolveSnap(testSetup({ seed }))).toThrow("seed");
});

test("a side that is not eleven different players is refused", () => {
	const short = OFFENSE.slice(1);
	const doubled = [DEFENSE[0]!, ...DEFENSE.slice(0, 10)];
	expect(() => resolveSnap(testSetup({ offense: short }))).toThrow("eleven");
	expect(() => resolveSnap(testSetup({ defense: doubled }))).toThrow("eleven");
});

test("a light box leaves a blitzing linebacker where he is", () => {
	const backer = (box: "base" | "light") =>
		resolveSnap(testSetup({ box, coverage: "qblitz" })).frames[0]!.f[
			15 * FRAME_VALUES
		]!;
	expect(backer("light")).toBe(backer("base"));
});

test("the receiver outside the second tight end lines up off the line", () => {
	const [splitEndDepth] = FORMS.jumbo.p[2]!;
	const [tightEndDepth] = FORMS.jumbo.p[3]!;
	expect(splitEndDepth).toBeLessThan(tightEndDepth);
});
