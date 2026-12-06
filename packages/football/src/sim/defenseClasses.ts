const SECOND_DOWN = 2;
const SECOND_DOWN_SHORT = 6;
const LATE_TO_GO_EDGES = [2, 6] as const;

// The NFL's sack rate per dropback and its run yards move with down and distance and little else: second downs share a rate whatever the distance up to six yards, and third and fourth downs split at two and six yards to go, the edges where the rate steps
export const DEFENSE_CLASS_LABELS = [
	"1st down",
	"2nd and 1-6",
	"2nd and 7+",
	"3rd-4th and 1-2",
	"3rd-4th and 3-6",
	"3rd-4th and 7+",
] as const;

export const DEFENSE_CLASS_COUNT = DEFENSE_CLASS_LABELS.length;

export const defenseClass = (down: number, toGo: number) => {
	if (down < SECOND_DOWN) {
		return 0;
	}
	if (down === SECOND_DOWN) {
		return toGo <= SECOND_DOWN_SHORT ? 1 : 2;
	}
	const edge = LATE_TO_GO_EDGES.findIndex((e) => toGo <= e);
	return 3 + (edge === -1 ? LATE_TO_GO_EDGES.length : edge);
};
