import { Icon } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

const STAR_COUNT = 5;

export const GradeStars = ({ count }: { count: number }) => (
	<span
		className="cp-stars"
		role="img"
		aria-label={fill(copy.coach.grades.stars, { count, max: STAR_COUNT })}
	>
		{Array.from({ length: STAR_COUNT }, (_, i) => (
			<Icon key={i} name={i < count ? "starFilled" : "star"} />
		))}
	</span>
);
