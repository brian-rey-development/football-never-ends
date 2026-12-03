import { idb } from "../../../db/idb.ts";
import { collegeOn } from "./enabled.ts";

// Programs whose head coach took a pro job after this college season. The offseason gives them a new coach even when results alone would have kept the old one. The coaches are read from the store by their role, so the college code does not depend on the executive code.
export const programsLosingCoach = async (
	season: number,
): Promise<ReadonlySet<number>> => {
	if (!collegeOn()) {
		return new Set();
	}
	try {
		const executives = await idb.cache.executives.getAll();
		return new Set(
			executives.flatMap((person) =>
				person.role === "coach"
					? person.collegeStints
							.filter((stint) => stint.endSeason === season)
							.map((stint) => stint.ctid)
					: [],
			),
		);
	} catch (error) {
		console.error("Could not read the coaches hired away", error);
		return new Set();
	}
};
