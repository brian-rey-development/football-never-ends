import { Text } from "@fne/ui";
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
				<Text tone={change > 0 ? "better" : "worse"}>
					{children !== undefined ? " " : null}({change > 0 ? "+" : null}
					{change})
				</Text>
			) : null}
		</>
	);
};

type Rating = {
	rating: number | undefined;
	change?: number;
	range?: readonly [number, number];
};

// With a range, the cell shows it when it is wide enough to matter, but sorting still uses the central estimate
const shownRating = ({ rating, range }: Rating) =>
	range || rating === undefined ? formatRatingRange(rating, range) : rating;

export const RatingCell = (rating: Rating) => (
	<RatingWithChange change={rating.change}>
		{shownRating(rating)}
	</RatingWithChange>
);

export const ratingSortValue = ({ rating, change = 0 }: Rating) =>
	rating === undefined ? undefined : rating + (change + 500) / 1000;
