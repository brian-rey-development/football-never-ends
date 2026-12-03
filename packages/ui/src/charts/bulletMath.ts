type LabelAnchor = "start" | "middle" | "end";
export type MarkerPlace = { anchor: LabelAnchor; row: 0 | 1 };

const EDGE_SHARE = 12;
const CLOSE_SHARE = 14;

const edgeAnchor = (percent: number): LabelAnchor => {
	if (percent <= EDGE_SHARE) {
		return "start";
	}
	return percent >= 100 - EDGE_SHARE ? "end" : "middle";
};

// Two thresholds close together, such as a salary floor just under the cap, turn their labels away from each other; one squeezed between two neighbours drops to a second row
export const markerPlaces = (percents: readonly number[]): MarkerPlace[] => {
	const order = percents.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
	const places: MarkerPlace[] = percents.map(() => ({
		anchor: "middle",
		row: 0,
	}));
	order.forEach(({ p, i }, k) => {
		const closeBelow = k > 0 && p - order[k - 1]!.p < CLOSE_SHARE;
		const closeAbove =
			k < order.length - 1 && order[k + 1]!.p - p < CLOSE_SHARE;
		places[i] =
			closeBelow && closeAbove
				? { anchor: "middle", row: 1 }
				: {
						anchor: closeAbove ? "end" : closeBelow ? "start" : edgeAnchor(p),
						row: 0,
					};
	});
	return places;
};
