import type { View } from "@fne/contract";
import { GradeSegments, Panel, Table, Text, type Column } from "@fne/ui";
import {
	GRADED_SKILLS,
	type GradedSkill,
} from "../../../common/staffSkills.ts";
import { copy, fill } from "../../copy.ts";
import { SkillLabel } from "./SkillLabel.tsx";

type Props = Pick<View<"coach">, "coach" | "grades" | "gradedAmong">;

const columnsOf = ({ grades, gradedAmong }: Props): Column<GradedSkill>[] => [
	{
		key: "skill",
		label: copy.coach.assessment.skill,
		align: "left",
		fill: true,
		cell: (skill) => (
			<SkillLabel skill={skill} label={copy.coach.assessment.skills[skill]} />
		),
	},
	{
		key: "segments",
		label: copy.coach.assessment.grade,
		align: "left",
		cell: (skill) =>
			grades[skill] ? (
				<GradeSegments value={grades[skill].stars} />
			) : (
				<Text tone="muted">{copy.staffTerms.grades.notGraded}</Text>
			),
	},
	{
		key: "rank",
		label: copy.coach.assessment.rank,
		cell: (skill) =>
			grades[skill] &&
			fill(copy.coach.assessment.rankValue, {
				rank: grades[skill].rank,
				count: gradedAmong,
			}),
	},
];

// Each hidden skill as five segments and its place among everyone graded in his role, never as a number of its own
export const Assessment = (props: Props) => (
	<Panel
		title={copy.coach.assessment.title}
		tip={copy.staffTerms.grades.tip}
		flush
	>
		<Table
			columns={columnsOf(props)}
			rows={[...GRADED_SKILLS[props.coach.role]]}
			rowKey={(skill) => skill}
		/>
	</Panel>
);
