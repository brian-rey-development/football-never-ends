// Tiebreaker - original sort order, rather than alphabetical (default)
export const baseSort = () => 0;

const UNDEFINED_KEY = "undefined";

// No search - return groups
export const groupByCategory = <Row>(
	results: Row[],
	getCategory: (row: Row) => string | undefined,
) => {
	const resultsGrouped = Object.groupBy(
		results,
		(row) => getCategory(row) ?? UNDEFINED_KEY,
	);

	const output = [];
	for (const category of Object.keys(resultsGrouped)) {
		if (resultsGrouped[category]) {
			output.push({
				category: category === UNDEFINED_KEY ? undefined : category,
				results: resultsGrouped[category],
			});
		}
	}
	return output;
};
