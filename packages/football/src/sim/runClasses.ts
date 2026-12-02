const STUFFED_MAX = 0;
const BREAKAWAY_MIN = 10;

export const RUN_CLASS_LABELS = [
	"stuffed (0 or fewer yards)",
	"normal gain (1-9 yards)",
	"breakaway (10+ yards)",
] as const;

export const runClass = (yds: number) => {
	if (yds <= STUFFED_MAX) {
		return 0;
	}
	return yds < BREAKAWAY_MIN ? 1 : 2;
};
