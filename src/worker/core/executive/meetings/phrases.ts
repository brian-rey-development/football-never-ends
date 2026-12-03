import { ordinal } from "@fne/kernel";
import type {
	OffenseScheme,
	TrainingFocus,
} from "../../../../common/executiveTypes.ts";

export const FOCUS_PHRASE: Record<TrainingFocus, string> = {
	balanced: "balanced work",
	passing: "passing",
	rushing: "the running game",
	blocking: "blocking",
	passRush: "pass rush",
	runDefense: "run defense",
	coverage: "coverage",
	conditioning: "conditioning",
	kicking: "the kicking game",
};

export const SCHEME_PHRASE: Record<OffenseScheme, string> = {
	westCoast: "West Coast",
	airRaid: "Air Raid",
	spread: "spread",
	proStyle: "pro-style",
	powerRun: "power run",
};

const SMALL_ORDINALS = [
	"first",
	"second",
	"third",
	"fourth",
	"fifth",
	"sixth",
	"seventh",
	"eighth",
	"ninth",
	"tenth",
];

export const ordinalWord = (n: number) => SMALL_ORDINALS[n - 1] ?? ordinal(n);
