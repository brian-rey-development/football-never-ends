import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import g from "../../../util/g.ts";

const EXTRA_OVER_PICKS = 7 / 6;

const sizeFor = (rounds: number) =>
	Math.round(rounds * g.get("numActiveTeams") * EXTRA_OVER_PICKS);

// A draft class of the default number of rounds. Prospects past this number are scrubs.
export const normalPoolSize = () =>
	sizeFor(defaultGameAttributes.numDraftRounds);

// A class is a sixth larger than the picks, and never smaller than a class of the default number of rounds
export const basePoolSize = () =>
	Math.max(sizeFor(g.get("numDraftRounds")), normalPoolSize());
