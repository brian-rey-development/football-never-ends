import {
	Button,
	CheckboxGroup,
	SectionHeading,
	Stack,
	type CheckOption,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import {
	categories,
	type LookingForState,
} from "../../../common/lookingFor.ts";
import { type SetLookingForState } from "./useLookingForState.ts";
import { picked, withPicked } from "./model.ts";

type CategoryKey = keyof LookingForState;

const ASSET_LABELS: Record<string, string> = {
	draftPicks: copy.tradingBlock.want.draftPicks,
	prospects: copy.tradingBlock.want.prospects,
	bestCurrentPlayers: copy.tradingBlock.want.bestCurrentPlayers,
};

const labelOf = (
	key: CategoryKey,
	option: { key: string; name: string; tooltip?: string },
) =>
	(key === "assets" ? ASSET_LABELS[option.key] : undefined) ??
	option.tooltip ??
	option.name;

const optionsOf = (key: CategoryKey): CheckOption[] =>
	categories[key].options.map((option) => ({
		id: option.key,
		label: labelOf(key, option),
	}));

const HEADINGS: Record<CategoryKey, string> = {
	positions: copy.tradingBlock.want.positions,
	skills: copy.tradingBlock.want.skills,
	assets: copy.tradingBlock.want.assets,
};

export const chosenCount = (state: LookingForState) =>
	(["positions", "skills", "assets"] as const).reduce(
		(sum, key) => sum + picked(state[key]).length,
		0,
	);

// What the user wants back, in the popover of the strip, since it conditions the offers and is rarely changed
export const WantFields = ({
	state,
	setState,
	clear,
}: {
	state: LookingForState;
	setState: SetLookingForState;
	clear: () => void;
}) => (
	<Stack gap="md">
		{(["positions", "skills", "assets"] as const).map((key) => (
			<div key={key}>
				<SectionHeading>{HEADINGS[key]}</SectionHeading>
				<CheckboxGroup
					label={HEADINGS[key]}
					options={optionsOf(key)}
					value={picked(state[key])}
					onChange={(ids) =>
						setState((cur) => ({
							...cur,
							[key]: withPicked(key, cur[key], ids),
						}))
					}
				/>
			</div>
		))}
		<Button
			variant="quiet"
			disabled={chosenCount(state) === 0}
			reason={copy.tradingBlock.unavailable.noList}
			onClick={clear}
		>
			{copy.tradingBlock.block.clearList}
		</Button>
	</Stack>
);
