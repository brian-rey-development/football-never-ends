import { ALL_PLAYS } from "@fne/field";
import type { PlayResolver } from "@fne/football/sim";
import { expect, test } from "vitest";
import {
	genLeague,
	initGameSim,
} from "../../../../test/engine/calibrationLeague.ts";
import { createFieldResolver } from "../fieldResolver/index.ts";
import { offenseCards } from "./index.ts";

const TIMEOUT_MS = 240_000;
const SCHEMES = [
	"westCoast",
	"airRaid",
	"spread",
	"proStyle",
	"powerRun",
] as const;

const cardIds = new Set(
	SCHEMES.flatMap((scheme) => offenseCards(scheme).map((card) => card.id)),
);

// Calls each card not yet run, whatever personnel the game has on the field
const callingEveryCard = (left: Set<string>): PlayResolver => {
	const field = createFieldResolver({
		seed: 3,
		playbooks: ["proStyle", "airRaid"],
	});
	return (input) => {
		const play = ALL_PLAYS.find(
			(p) => left.has(p.id) && p.kind === input.playType,
		)?.id;
		const outcome = field(play ? { ...input, called: { play } } : input);
		if (play) {
			left.delete(play);
		}
		return outcome;
	};
};

test(
	"every play card a coach can click runs on the field",
	async () => {
		await genLeague();
		const left = new Set(cardIds);
		const resolver = callingEveryCard(left);
		for (let game = 0; game < 3 && left.size > 0; game += 1) {
			const { sim } = await initGameSim([0, 1], true, undefined, resolver);
			sim.run();
		}
		expect(cardIds.size).toBeGreaterThan(20);
		expect([...left]).toEqual([]);
	},
	TIMEOUT_MS,
);
