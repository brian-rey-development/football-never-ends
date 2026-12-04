import { makeSeededRandom, shuffled } from "@fne/kernel";
import { BaseSequencer, type TestSpecification } from "vitest/node";

type Spec = { moduleId: string; project: { name: string } };

const byModuleId = (a: Spec, b: Spec) =>
	a.moduleId < b.moduleId ? -1 : a.moduleId > b.moduleId ? 1 : 0;

// The glob can list files in any order, so they are sorted by path before the shuffle and only the seed decides where each one lands
export const shuffleWithinProjects = <T extends Spec>(
	specs: readonly T[],
	seed: number,
): T[] => {
	const projects = [...new Set(specs.map((spec) => spec.project.name))];
	const rng = makeSeededRandom(seed);
	return projects.flatMap((name) =>
		shuffled(
			specs.filter((spec) => spec.project.name === name).toSorted(byModuleId),
			rng,
		),
	);
};

// Vitest's random sequencer shuffles the files of every project into one list, so a worker that finishes a football file is handed a package file and loads a new setup, which made the fast tier about a fifth slower. This one keeps the projects in the default order and shuffles the files inside each, so each worker loads its setup once
export default class ShuffledSequencer extends BaseSequencer {
	override async sort(files: TestSpecification[]) {
		const { shuffle, seed } = this.ctx.config.sequence;
		const sorted = await super.sort(files);
		return shuffle ? shuffleWithinProjects(sorted, seed) : sorted;
	}
}
