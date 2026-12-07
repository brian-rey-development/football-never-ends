import { BarList, GradeSegments, Text, type BarRow } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type Grade = { stars: number; rank: number };

export const gradeRow = (
	key: string,
	label: string,
	grade: Grade | undefined,
	field: number,
): BarRow => ({
	key,
	label,
	bar: grade ? (
		<GradeSegments value={grade.stars} />
	) : (
		<Text tone="muted">{copy.staffTerms.grades.notGraded}</Text>
	),
	value: grade
		? fill(copy.staffTerms.grades.rank, { rank: grade.rank, count: field })
		: null,
});

// A hidden skill read as one to five stars with its place among the league's coaches, never as a number
export const GradeBars = ({
	rows,
	label,
}: {
	rows: BarRow[];
	label: string;
}) => (
	<BarList
		rows={rows}
		label={label}
		head={{
			bar: copy.staffTerms.grades.gradeHead,
			value: copy.staffTerms.grades.rankHead,
		}}
	/>
);
