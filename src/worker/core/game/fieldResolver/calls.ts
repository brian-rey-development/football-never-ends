import {
	FORMS_BY_PERSONNEL,
	offenseBook,
	type DCallId,
	type PlaybookEntry,
} from "@fne/field";
import type { SnapInput } from "@fne/football/sim";
import { choiceWith, type Rng } from "@fne/kernel";
import type { OffenseScheme } from "../../../../common/executiveTypes.ts";
import { offenseGroup } from "./slots.ts";
import type { PlayFamily } from "../../../../common/liveCall.ts";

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

const RUN_FAMILIES: Partial<Record<PlayFamily, readonly string[]>> = {
	inside: ["inside"],
	outside: ["outside", "tackle"],
};

const inFamily = (play: PlaybookEntry, family: PlayFamily) =>
	play.kind === "pass"
		? play.depth === family
		: (RUN_FAMILIES[family]?.includes(play.run?.k ?? "") ?? false);

// A book or a personnel group can lack the family asked for, and then any fitting play is run
const narrowed = (plays: PlaybookEntry[], family: PlayFamily | undefined) => {
	const asked = family ? plays.filter((p) => inFamily(p, family)) : [];
	return asked.length > 0 ? asked : plays;
};

export const callPlay = (
	{ playType, offense, field }: SnapInput,
	scheme: OffenseScheme,
	rng: Rng,
	family?: PlayFamily,
) => {
	const forms = FORMS_BY_PERSONNEL[offenseGroup(offense)];
	const book = offenseBook({
		scheme: { off: BOOKS[scheme], def: "singleHigh" },
	});
	const fitting = book.filter(
		(play) => play.kind === playType && !play.rare && forms.includes(play.form),
	);
	return choiceWith(rng, weighted(narrowed(fitting, family), field.toGo)).id;
};
