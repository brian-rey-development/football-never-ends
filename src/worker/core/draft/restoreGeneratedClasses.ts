import { PHASE } from "../../../common/constants.ts";
import { actualPhase } from "../../util/actualPhase.ts";
import g from "../../util/g.ts";
import genPlayers from "./genPlayers.ts";

const CLASSES_KEPT = 3;

// The game keeps three classes ahead. This season's class is one of them until its draft starts, and the class three seasons out joins when players are re-signed.
export const firstYearOwed = () =>
	g.get("season") + (actualPhase() < PHASE.DRAFT ? 0 : 1);

export const lastYearOwed = () =>
	g.get("season") +
	(actualPhase() < PHASE.RESIGN_PLAYERS ? CLASSES_KEPT - 1 : CLASSES_KEPT);

export const yearsOwed = () => {
	const first = firstYearOwed();
	return Array.from(
		{ length: lastYearOwed() - first + 1 },
		(_, i) => first + i,
	);
};

// While the college league supplied the classes the generator stood down, so a league that turns it off has classes missing. Each is filled up to its size, around whoever is already in it.
export const restoreGeneratedClasses = async () => {
	if (g.get("collegeLeague")) {
		return;
	}
	for (const year of yearsOwed()) {
		await genPlayers(year);
	}
};
