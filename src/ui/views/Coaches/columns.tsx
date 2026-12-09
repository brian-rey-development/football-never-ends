import { Text } from "@fne/ui";
import type { CoachScheme } from "../../../common/executiveTypes.ts";
import {
	GRADED_SKILLS,
	type GradedSkill,
	type StaffRole,
} from "../../../common/staffSkills.ts";
import type { Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { GradeStars } from "../Coach/GradeStars.tsx";
import { GRADE_TIPS, shortSideLabels } from "../Coach/labels.ts";

type Grades = Partial<Record<GradedSkill, { stars: number; rank: number }>>;

export const SchemeCell = ({ scheme }: { scheme: Partial<CoachScheme> }) => {
	const [first, second] = shortSideLabels(scheme);
	return (
		<>
			{first}
			{second ? <Text tone="sub">{second}</Text> : null}
		</>
	);
};

const RANK = copy.coaches.rankNote;

// The short heads for the names too wide for a table that holds four grades and a record
const HEADS: Partial<Record<GradedSkill, string>> = copy.staffTerms.gradeHeads;

export const gradeColumns = <Row,>(
	role: StaffRole,
	gradesOf: (row: Row) => Grades | undefined,
): Column<Row>[] =>
	GRADED_SKILLS[role].map((skill: GradedSkill) => ({
		key: skill,
		label: HEADS[skill] ?? copy.staffTerms.grades[skill],
		tip: GRADE_TIPS[skill] ?? copy.staffTerms.grades.tip,
		align: "left" as const,
		ascendingFirst: true,
		cell: (row: Row) => {
			const grade = gradesOf(row)?.[skill];
			return grade ? (
				<>
					<GradeStars count={grade.stars} />
					<Text tone="sub">{fill(RANK, { rank: grade.rank })}</Text>
				</>
			) : null;
		},
		sortValue: (row: Row) => gradesOf(row)?.[skill]?.rank,
	}));
