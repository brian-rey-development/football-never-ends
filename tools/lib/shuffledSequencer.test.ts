import { describe, expect, test } from "vitest";
import { shuffleWithinProjects } from "./shuffledSequencer.ts";

const FILES_PER_PROJECT = 20;

const specsOf = (name: string) =>
	Array.from({ length: FILES_PER_PROJECT }, (_, i) => ({
		moduleId: `${name}/file${String(i).padStart(2, "0")}.test.ts`,
		project: { name },
	}));

const SPECS = [...specsOf("football"), ...specsOf("packages")];
const ids = (specs: readonly { moduleId: string }[]) =>
	specs.map((spec) => spec.moduleId);

describe("shuffleWithinProjects", () => {
	test("one seed always gives one order, whatever order each project listed its files in", () => {
		expect(ids(shuffleWithinProjects(SPECS, 7))).toEqual(
			ids(
				shuffleWithinProjects(
					[
						...specsOf("football").toReversed(),
						...specsOf("packages").toReversed(),
					],
					7,
				),
			),
		);
	});

	test("another seed gives another order of the same files", () => {
		const a = ids(shuffleWithinProjects(SPECS, 7));
		const b = ids(shuffleWithinProjects(SPECS, 8));
		expect(a).not.toEqual(b);
		expect(a.toSorted()).toEqual(b.toSorted());
	});

	test("each project's files stay together, in the order the projects came in", () => {
		const names = shuffleWithinProjects(SPECS, 7).map(
			(spec) => spec.project.name,
		);
		expect(names).toEqual(SPECS.map((spec) => spec.project.name));
	});
});
