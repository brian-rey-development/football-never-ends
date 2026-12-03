import local from "../worker/util/local.ts";
import { getScoutingKey } from "../worker/core/scouting/estimate/levels.ts";

export const setScoutingLevels = (levels: Record<number, number>) => {
	for (const [tid, level] of Object.entries(levels)) {
		local.scoutingLevels.set(getScoutingKey(Number(tid)), level);
	}
};

// Every team scouts at one level, whatever its key, for tests of what a budget is worth
export class ConstantLevels extends Map<string, number> {
	level: number;
	constructor(level: number) {
		super();
		this.level = level;
	}
	override has() {
		return true;
	}
	override get() {
		return this.level;
	}
}
