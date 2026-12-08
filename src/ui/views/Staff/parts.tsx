import {
	BarList,
	GradeSegments,
	SectionHeading,
	Stack,
	Text,
	Tip,
	type BarRow,
} from "@fne/ui";
import {
	GRADED_SKILLS,
	type GradedSkill,
	type StaffRole,
} from "../../../common/staffSkills.ts";
import { copy, fill } from "../../copy.ts";
import { SkillLabel } from "../Coach/SkillLabel.tsx";

type Grade = { stars: number; rank: number };

export const gradeRow = (
	key: string,
	label: BarRow["label"],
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

type Assessed = {
	grades: Partial<Record<GradedSkill, Grade>> | undefined;
	gradedAmong: number;
};

// The graded skills of one coach in his role
export const Assessment = ({
	staffRole,
	coach,
}: {
	staffRole: StaffRole;
	coach: Assessed;
}) => (
	<Stack gap="sm">
		<SectionHeading>
			<Tip tip={copy.staffTerms.grades.tip}>{copy.staff.grades.title}</Tip>
		</SectionHeading>
		<GradeBars
			label={`${copy.staffTerms.role[staffRole]} ${copy.staff.grades.title}`}
			rows={GRADED_SKILLS[staffRole].map((skill: GradedSkill) =>
				gradeRow(
					skill,
					<SkillLabel skill={skill} label={copy.staffTerms.grades[skill]} />,
					coach.grades?.[skill],
					coach.gradedAmong,
				),
			)}
		/>
	</Stack>
);
