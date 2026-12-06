import { GradeSegments } from "@fne/ui";

export const GradeStars = ({ count }: { count: number }) => (
	<GradeSegments value={count} />
);
