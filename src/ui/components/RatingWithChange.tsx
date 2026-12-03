import clsx from "clsx";
import { formatRatingRange } from "../../common/ratingRange.ts";

const RatingWithChange = ({
	change = 0,
	children,
}: {
	change?: number;
	children?: number | string;
}) => {
	return (
		<>
			{children}
			{change !== 0 ? (
				<span
					className={clsx({
						"text-success": change > 0,
						"text-danger": change < 0,
					})}
				>
					{children !== undefined ? " " : null}({change > 0 ? "+" : null}
					{change})
				</span>
			) : null}
		</>
	);
};

// With a range, the cell shows it when it is wide enough to matter, but sorting still uses the central estimate
export const wrappedRatingWithChange = (
	rating: number | undefined,
	change: number | undefined = 0,
	range?: readonly [number, number],
) => {
	const shown =
		range || rating === undefined ? formatRatingRange(rating, range) : rating;
	const formatted = `${shown} ${change !== 0 ? `(${change > 0 ? "+" : ""}${change})` : ""}`;

	return {
		value: <RatingWithChange change={change}>{shown}</RatingWithChange>,
		exportValue: shown,
		sortValue:
			rating === undefined ? undefined : rating + (change + 500) / 1000,
		searchValue: formatted,
	};
};
