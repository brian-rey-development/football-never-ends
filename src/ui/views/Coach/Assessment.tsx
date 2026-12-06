import type { View } from "@fne/contract";
import { GradeSegments, Panel, Table, type Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type Props = Pick<View<"coach">, "grades" | "gradedAmong">;

const SKILLS = ["offense", "development", "defense"] as const;
type Skill = (typeof SKILLS)[number];
const SEGMENTS = 5;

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
		key: "value",
		label: copy.coach.assessment.score,
		cell: (skill) =>
			fill(copy.coach.assessment.gradeValue, {
				grade: grades[skill].stars,
				max: SEGMENTS,
			}),
	},
	{
		key: "rank",
		label: fill(copy.coach.assessment.rank, { count: gradedAmong }),
		cell: (skill) => grades[skill].rank,
	},
];

// Each skill as five segments, its grade out of five and its place among every graded head coach, each number under its own heading
export const Assessment = (props: Props) => (
	<Panel title={copy.coach.assessment.title} span={6} flush>
		<Table
			columns={columnsOf(props)}
			rows={[...SKILLS]}
			rowKey={(skill) => skill}
		/>
	</Panel>
);
