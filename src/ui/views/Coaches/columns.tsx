import { Text } from "@fne/ui";
import type { CoachScheme } from "../../../common/executiveTypes.ts";
import type { Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { GradeStars } from "../Coach/GradeStars.tsx";
import { defenseLabel, offenseLabel } from "../Coach/labels.ts";

const SKILLS = [
	"development",
	"offense",
	"defense",
	"talentEvaluation",
] as const;

type Skill = (typeof SKILLS)[number];

type Grades = Record<Skill, { stars: number; rank: number }>;

export const SchemeCell = ({ scheme }: { scheme: CoachScheme }) => (
	<>
		{offenseLabel(scheme)}
		<Text tone="sub">{defenseLabel(scheme)}</Text>
	</>
);

const RANK = copy.coaches.rankNote;

export const gradeColumns = <Row,>(
	gradesOf: (row: Row) => Grades | undefined,
): Column<Row>[] =>
	SKILLS.map((skill) => ({
		key: skill,
		label: copy.staffTerms.grades[skill],
		tip: copy.staffTerms.grades.tip,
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
		sortValue: (row: Row) => gradesOf(row)?.[skill].rank,
	}));
