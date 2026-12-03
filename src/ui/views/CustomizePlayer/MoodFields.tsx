import { MOOD_TRAITS } from "../../../common/constants.ts";
import { HelpPopover } from "../../components/HelpPopover.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import CustomMoodItemsForm from "./CustomMoodItemsForm.tsx";
import type { SectionProps } from "./formState.ts";

export const MoodTraitsField = ({ p, godMode, handleChange }: SectionProps) => (
	<div
		className="col-3 mb-3"
		role="group"
		aria-labelledby="customize-player-mood-traits"
	>
		<div className="form-label" id="customize-player-mood-traits">
			{copy.customizePlayer.moodTraits}
		</div>
		{helpers.keys(MOOD_TRAITS).map((trait) => (
			<div className="form-check" key={trait}>
				<label className="form-check-label">
					<input
						className="form-check-input"
						type="checkbox"
						checked={p.moodTraits.includes(trait)}
						disabled={!godMode}
						onChange={handleChange.bind(null, "moodTraits", trait)}
					/>
					{MOOD_TRAITS[trait]}
				</label>
			</div>
		))}
	</div>
);

export const CustomMoodItemsField = ({
	p,
	godMode,
	handleChange,
}: SectionProps) => (
	<div
		className="col-sm-9 mb-3"
		role="group"
		aria-labelledby="customize-player-custom-mood-items"
	>
		<div className="form-label" id="customize-player-custom-mood-items">
			{copy.customizePlayer.customMoodItems}{" "}
			<HelpPopover title={copy.customizePlayer.customMoodItems}>
				{copy.customizePlayer.customMoodHelp}
			</HelpPopover>
		</div>
		<CustomMoodItemsForm
			godMode={godMode}
			handleChange={handleChange}
			customMoodItems={p.customMoodItems}
		/>
	</div>
);
