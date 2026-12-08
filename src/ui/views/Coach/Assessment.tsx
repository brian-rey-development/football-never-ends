import type { View } from "@fne/contract";
import { GradeSegments, Panel, Table, type Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type Props = Pick<View<"coach">, "grades" | "gradedAmong">;

const SKILLS = [
	"offense",
	"development",
	"defense",
	"talentEvaluation",
] as const;
type Skill = (typeof SKILLS)[number];

const columnsOf = ({ grades, gradedAmong }: Props): Column<Skill>[] => [
	{
		key: "skill",
		label: copy.coach.assessment.skill,
		align: "left",
		fill: true,
		cell: (skill) => copy.coach.assessment.skills[skill],
	},
	{
		key: "segments",
		label: copy.coach.assessment.grade,
		align: "left",
		cell: (skill) => <GradeSegments value={grades[skill].stars} />,
	},
	{
		key: "rank",
		label: copy.coach.assessment.rank,
		cell: (skill) =>
			fill(copy.coach.assessment.rankValue, {
				rank: grades[skill].rank,
				count: gradedAmong,
			}),
	},
];

// Each hidden skill as five segments and its place among every graded head coach, never as a number of its own
export const Assessment = (props: Props) => (
	<Panel
		title={copy.coach.assessment.title}
		tip={copy.staffTerms.grades.tip}
		flush
	>
		<Table
			columns={columnsOf(props)}
			rows={[...SKILLS]}
			rowKey={(skill) => skill}
		/>
	</Panel>
);
