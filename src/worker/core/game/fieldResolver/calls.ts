import {
	ALL_PLAYS,
	FORMS_BY_PERSONNEL,
	offenseBook,
	type DCallId,
	type PlaybookEntry,
} from "@fne/field";
import type { SnapInput } from "@fne/football/sim";
import { choiceWith, type Rng } from "@fne/kernel";
import type { OffenseScheme } from "../../../../common/executiveTypes.ts";
import { offenseGroup } from "./slots.ts";

const BOOKS = {
	westCoast: "westCoast",
	airRaid: "vertical",
	spread: "spread",
	proStyle: "pro",
	powerRun: "power",
} as const satisfies Record<OffenseScheme, string>;

type Defense = SnapInput["defensiveCall"];

const COVERAGES: Record<
	Defense["shell"],
	Record<"base" | "blitz", DCallId[]>
> = {
	oneHigh: { base: ["c3", "c1"], blitz: ["mike", "will", "fire", "sfire"] },
	twoHigh: { base: ["c2", "c4"], blitz: ["tblitz", "qblitz"] },
};

export const callCoverage = ({ shell, blitz }: Defense, rng: Rng) =>
	choiceWith(rng, COVERAGES[shell][blitz ? "blitz" : "base"]);

const SHORT_TO_GO = 3;
const MEDIUM_TO_GO = 8;
// How much more often a pass whose depth fits the distance is called
const FIT_WEIGHT = 3;

const depthFor = (toGo: number) => {
	if (toGo <= SHORT_TO_GO) {
		return "quick";
	}
	return toGo <= MEDIUM_TO_GO ? "mid" : "deep";
};

const weighted = (plays: PlaybookEntry[], toGo: number) =>
	plays.flatMap((play) => {
		const fits = play.kind === "pass" && play.depth === depthFor(toGo);
		return Array.from({ length: fits ? FIT_WEIGHT : 1 }, () => play);
	});

export const bookFor = (scheme: OffenseScheme): PlaybookEntry[] =>
	offenseBook({ scheme: { off: BOOKS[scheme], def: "singleHigh" } });

// The play a coach named is the play that runs, whoever is on the field
const named = (id: string, playType: SnapInput["playType"]) => {
	const play = ALL_PLAYS.find((p) => p.id === id);
	if (play?.kind !== playType) {
		throw new Error(`${id} is not a ${playType} play`);
	}
	return play.id;
};

export const callPlay = (
	{ playType, offense, field, called }: SnapInput,
	scheme: OffenseScheme,
	rng: Rng,
) => {
	if (called?.play) {
		return named(called.play, playType);
	}
	const forms = FORMS_BY_PERSONNEL[offenseGroup(offense)];
	const fitting = bookFor(scheme).filter(
		(play) => play.kind === playType && !play.rare && forms.includes(play.form),
	);
	return choiceWith(rng, weighted(fitting, field.toGo)).id;
};
