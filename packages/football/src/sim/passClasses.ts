const LATE_DOWN = 3;
const LATE_TO_GO_EDGES = [2, 4, 6, 9, 12] as const;
const YAC_AIR_EDGES = [0, 5, 10, 15, 20] as const;

export const AIR_CLASS_LABELS = [
	"1st-2nd down",
	"3rd-4th and 1-2",
	"3rd-4th and 3-4",
	"3rd-4th and 5-6",
	"3rd-4th and 7-9",
	"3rd-4th and 10-12",
	"3rd-4th and 13+",
] as const;

export const YAC_CLASS_LABELS = [
	"air yards < 0",
	"air yards 0-4",
	"air yards 5-9",
	"air yards 10-14",
	"air yards 15-19",
	"air yards 20+",
] as const;

export const airYardsClass = (down: number, toGo: number) => {
	if (down < LATE_DOWN) {
		return 0;
	}
	const edge = LATE_TO_GO_EDGES.findIndex((e) => toGo <= e);
	return 1 + (edge === -1 ? LATE_TO_GO_EDGES.length : edge);
};

export const yacClass = (airYds: number) => {
	const edge = YAC_AIR_EDGES.findIndex((e) => airYds < e);
	return edge === -1 ? YAC_AIR_EDGES.length : edge;
};
