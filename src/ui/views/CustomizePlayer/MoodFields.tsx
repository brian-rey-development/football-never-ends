import { Checkbox, Cluster, FieldGroup } from "@fne/ui";
import { MOOD_TRAITS } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import CustomMoodItemsForm from "./CustomMoodItemsForm.tsx";
import type { SectionProps } from "./formState.ts";

export const MoodTraitsField = ({ p, godMode, handleChange }: SectionProps) => (
	<FieldGroup label={copy.customizePlayer.moodTraits}>
		<Cluster gap="md">
			{helpers.keys(MOOD_TRAITS).map((trait) => (
				<Checkbox
					key={trait}
					label={MOOD_TRAITS[trait]}
					checked={p.moodTraits.includes(trait)}
					disabled={!godMode}
					onChange={(checked) => {
						handleChange("moodTraits", trait, {
							target: { value: trait, checked },
						});
					}}
				/>
			))}
		</Cluster>
	</FieldGroup>
);

export const CustomMoodItemsField = ({
	p,
	godMode,
	handleChange,
}: SectionProps) => (
	<FieldGroup
		label={copy.customizePlayer.customMoodItems}
		hint={copy.customizePlayer.customMoodHint}
	>
		<CustomMoodItemsForm
			godMode={godMode}
			handleChange={handleChange}
			customMoodItems={p.customMoodItems}
		/>
	</FieldGroup>
);
