import { ALL_DCALLS } from "@fne/field";
import type { OffenseScheme } from "../../../../common/executiveTypes.ts";
import { bookFor } from "../fieldResolver/calls.ts";
import { defenseCard } from "./defense.ts";
import { offenseCard } from "./offense.ts";

// Every play of the book a coach may call, rare ones left to the coordinator
export const offenseCards = (scheme: OffenseScheme) =>
	bookFor(scheme)
		.filter((play) => !play.rare)
		.map(offenseCard);

export const defenseCards = () => ALL_DCALLS.map(defenseCard);
