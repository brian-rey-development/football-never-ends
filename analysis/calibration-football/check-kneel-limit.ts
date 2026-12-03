// Prints how the lead at which an offense kneels as if the defense had no timeouts (KNEEL_TIMEOUT_LEAD_LIMIT in kneelRules.ts) lines up with nflverse: the snaps of a leading offense in the last six minutes of the game where the sim's rule disagrees with the NFL about a kneel, for each lead, and the lead that disagrees least in each season alone and in each season left out. It writes nothing, because the data does not identify the limit, see kneelRules.ts.
import { KNEEL_TIMEOUT_LEAD_LIMIT } from "@fne/football/sim";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import {
	COLUMNS,
	WINDOW_MINUTES,
	bestLimit,
	profile,
	toSnap,
	type KneelSnap,
} from "./kneelFitting.ts";

const readSnaps = async () => {
	const snaps: KneelSnap[] = [];
	for (const season of SEASONS) {
		for await (const r of readNflRows(seasonPath(season), COLUMNS)) {
			const snap = toSnap(r, season);
			if (snap) {
				snaps.push(snap);
			}
		}
	}
	return snaps;
};

const snaps = await readSnaps();
console.log(
	`${snaps.length} snaps of a leading offense in the last ${WINDOW_MINUTES} minutes`,
);
console.log(
	`Disagreements by limit: ${profile(snaps)
		.map(({ limit, errors }) => `${limit}: ${errors}`)
		.join(", ")}`,
);
for (const season of SEASONS) {
	const others = snaps.filter((s) => s.season !== season);
	const held = snaps.filter((s) => s.season === season);
	const chosen = bestLimit(others).limit;
	const heldErrors = profile(held).find((p) => p.limit === chosen)?.errors;
	console.log(
		`${season}: best alone ${bestLimit(held).limit}, best without it ${chosen} with ${heldErrors} of ${held.length} disagreements on it`,
	);
}
console.log(`The sim's limit is ${KNEEL_TIMEOUT_LEAD_LIMIT}`);
