import { assert, describe, test } from "vitest";
import { mean } from "@fne/kernel";
import {
	ATTRIBUTE_CENTER,
	ATTRIBUTE_SPREAD,
} from "../kernel/attributes/engine.ts";
import { DC_SPEC, OC_SPEC } from "../kernel/coordinatorSpec.ts";
import { isDc, isOc } from "../kernel/roles.ts";
import { AT, coachOf, staffInput, tenureOf } from "../testing/coachKit.ts";
import { generateCoordinators } from "./coordinators.ts";
import type { CoordinatorOpening } from "./plan.ts";

const BATCH = 1500;
// The mean of the knowledge attributes keeps "about as much" spread as one attribute, between these shares of it
const MEAN_SPREAD_SHARE = [0.85, 1.05] as const;

const head = coachOf(7, {
	scheme: { offense: "airRaid", defense: "threeFour" },
	tenures: [tenureOf(3, 2027)],
});

const openingsFor = (count: number): CoordinatorOpening[] =>
	Array.from({ length: count }, (_, i) => ({
		tid: i,
		role: i % 2 === 0 ? ("oc" as const) : ("dc" as const),
		head,
		start: AT,
	}));

const deviation = (values: number[]) => {
	const center = mean(values)!;
	return Math.sqrt(mean(values.map((v) => (v - center) ** 2))!);
};

const people = generateCoordinators(staffInput(), openingsFor(BATCH * 2), []);
const ocs = people.filter(isOc);
const dcs = people.filter(isDc);

describe("generateCoordinators", () => {
	test("gives each opening one person in order, on the head coach's schemes", () => {
		const [oc, dc] = generateCoordinators(staffInput(), openingsFor(2), []);
		assert.deepInclude(oc, { eid: 1000, role: "oc", scheme: "airRaid" });
		assert.deepInclude(dc, { eid: 1001, role: "dc", scheme: "threeFour" });
		assert.deepStrictEqual(oc!.tenures, [{ tid: 0, start: AT, hcEid: 7 }]);
	});

	test("draws the same person from the same seed and eid", () => {
		assert.deepStrictEqual(
			generateCoordinators(staffInput(), openingsFor(2), []),
			generateCoordinators(staffInput(), openingsFor(2), []),
		);
	});

	test("draws every attribute of both roles between 0 and 1", () => {
		const keys = (spec: typeof OC_SPEC | typeof DC_SPEC) =>
			["version", ...spec.knowledge, ...spec.others].toSorted();
		assert.deepStrictEqual(
			Object.keys(ocs[0]!.traits).toSorted(),
			keys(OC_SPEC),
		);
		assert.deepStrictEqual(
			Object.keys(dcs[0]!.traits).toSorted(),
			keys(DC_SPEC),
		);
		for (const { traits } of people) {
			for (const value of Object.values(traits)) {
				assert.isAtLeast(value, 0);
				assert.isAtMost(value, 1);
			}
		}
	});

	test("centers a batch on the norm", () => {
		assert.closeTo(
			mean(ocs.map((p) => p.traits.passingKnowledge))!,
			ATTRIBUTE_CENTER,
			0.005,
		);
		assert.closeTo(
			mean(dcs.map((p) => p.traits.blitzRate))!,
			ATTRIBUTE_CENTER,
			0.005,
		);
	});

	test.each([
		[
			"OC",
			ocs.map((p) => [p.traits.passingKnowledge, p.traits.rushingKnowledge]),
		],
		[
			"DC",
			dcs.map((p) => [
				p.traits.passRushKnowledge,
				p.traits.coverageKnowledge,
				p.traits.runDefenseKnowledge,
			]),
		],
	])(
		"the mean of one %s's knowledge varies about as much as one attribute",
		(_, knowledge) => {
			const share =
				deviation(knowledge.map((values) => mean(values)!)) / ATTRIBUTE_SPREAD;
			assert.isAbove(share, MEAN_SPREAD_SHARE[0]);
			assert.isBelow(share, MEAN_SPREAD_SHARE[1]);
		},
	);
});
