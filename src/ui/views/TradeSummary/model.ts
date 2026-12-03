type SeasonRow = {
	teams: { won?: number; statTeam?: number }[];
};

export type ChartKind = "win" | "av";

const MIN_SEASONS = 2;

// A single season is a dot, not a trend, so the charts wait for a second one. AV also waits for the players who moved to produce some
export const chartKinds = (rows: SeasonRow[]): ChartKind[] => {
	const played = rows.filter((row) =>
		row.teams.some((t) => t.won !== undefined),
	);
	const produced = rows.some((row) =>
		row.teams.some((t) => (t.statTeam ?? 0) > 0),
	);
	if (played.length < MIN_SEASONS) {
		return [];
	}
	return produced ? ["win", "av"] : ["win"];
};
