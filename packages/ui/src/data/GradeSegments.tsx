import { fill, uiStrings } from "../host.ts";

const SEGMENTS = 5;

// A grade from one to five as five segments, filled left to right. The label names the value for assistive tech, since the fill alone carries it
export const GradeSegments = ({
	value,
	max = SEGMENTS,
}: {
	value: number;
	max?: number;
}) => (
	<span
		className="ds-segments"
		role="img"
		aria-label={fill(uiStrings().grade.label, { value, max })}
	>
		{Array.from({ length: max }, (_, i) => (
			<i key={i} className={i < value ? "ds-segment-on" : undefined} />
		))}
	</span>
);
