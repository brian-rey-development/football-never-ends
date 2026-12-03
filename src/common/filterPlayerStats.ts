type ProcessedStats = Readonly<Record<string, unknown>>;

// Filter based on if player has any stats, for use in box score and player game log
export const filterPlayerStats = (
	p: { processed: ProcessedStats },
	stats: string[],
) => {
	return stats.some(
		(stat) =>
			p.processed[stat] !== undefined &&
			p.processed[stat] !== 0 &&
			stat !== "fmbLost" &&
			stat !== "fp",
	);
};
