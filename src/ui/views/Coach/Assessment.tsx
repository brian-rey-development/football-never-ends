import type { View } from "@fne/contract";
import { GradeSegments, Panel } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type Props = Pick<View<"coach">, "grades" | "gradedAmong">;

const SKILLS = ["offense", "development", "defense"] as const;
const SEGMENTS = 5;

// Each skill as five segments, its grade out of five and its place among every graded head coach, each number under its own heading
export const Assessment = ({ grades, gradedAmong }: Props) => (
	<Panel title={copy.coach.assessment.title} span={6}>
		<div className="cp-assess">
			<span />
			<span />
			<span className="cp-assess-head">{copy.coach.assessment.grade}</span>
			<span className="cp-assess-head">
				{fill(copy.coach.assessment.rank, { count: gradedAmong })}
			</span>
			{SKILLS.map((skill) => (
				<div key={skill} className="cp-assess-row">
					<span>{copy.coach.assessment.skills[skill]}</span>
					<GradeSegments value={grades[skill].stars} />
					<span className="cp-assess-num">
						{fill(copy.coach.assessment.gradeValue, {
							grade: grades[skill].stars,
							max: SEGMENTS,
						})}
					</span>
					<span className="cp-assess-num">{grades[skill].rank}</span>
				</div>
			))}
		</div>
	</Panel>
);
