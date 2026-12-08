import { Tip } from "@fne/ui";
import type { GradedSkill } from "../../../common/staffSkills.ts";
import { GRADE_TIPS } from "./labels.ts";

export const SkillLabel = ({
	skill,
	label,
}: {
	skill: GradedSkill;
	label: string;
}) => {
	const tip = GRADE_TIPS[skill];
	return tip ? <Tip tip={tip}>{label}</Tip> : label;
};
