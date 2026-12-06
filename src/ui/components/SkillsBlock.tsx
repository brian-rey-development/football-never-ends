import { Text, Tip } from "@fne/ui";
import { useLocal } from "../util/local.ts";
import { SKILLS } from "../../common/constants.ts";

const MORE = "...";

export const SkillsBlock = ({
	numSkillsBeforeTruncate,
	skills,
}: {
	numSkillsBeforeTruncate?: number;
	skills?: string[];
}) => {
	const { fullNames } = useLocal(["fullNames"]);
	if (skills === undefined) {
		return null;
	}
	const truncate =
		!fullNames &&
		numSkillsBeforeTruncate !== undefined &&
		skills.length > numSkillsBeforeTruncate;
	const shown = truncate ? skills.slice(0, numSkillsBeforeTruncate) : skills;
	const hidden = truncate ? skills.slice(numSkillsBeforeTruncate) : [];
	return (
		<span>
			{shown.map((skill) => (
				<Text key={skill} tone="muted" title={SKILLS[skill]}>
					{" "}
					{skill}
				</Text>
			))}
			{truncate ? (
				<>
					{" "}
					<Tip tip={hidden.join(" ")}>{MORE}</Tip>
				</>
			) : null}
		</span>
	);
};
