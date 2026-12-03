import type { View } from "@fne/contract";
import {
	KeyValues,
	Panel,
	SectionHeading,
	Stack,
	type StatItem,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { ARCHETYPE_LABEL } from "./labels.ts";

type Hidden = NonNullable<View<"gm">["hidden"]>;

const DECIMALS = 2;

const { traits: TRAIT_LABELS, positions: POSITION_LABELS } = copy.gm.godMode;

const TRAITS = [
	["winNow", TRAIT_LABELS.winNow],
	["pickValue", TRAIT_LABELS.pickValue],
	["riskTolerance", TRAIT_LABELS.riskTolerance],
	["capDiscipline", TRAIT_LABELS.capDiscipline],
	["activity", TRAIT_LABELS.activity],
	["endowment", TRAIT_LABELS.endowment],
	["candor", TRAIT_LABELS.candor],
] as const;

const POSITIONS = [
	["QB", POSITION_LABELS.QB],
	["OL", POSITION_LABELS.OL],
	["DL", POSITION_LABELS.DL],
	["LB", POSITION_LABELS.LB],
	["DB", POSITION_LABELS.DB],
	["SKILL", POSITION_LABELS.SKILL],
	["ST", POSITION_LABELS.ST],
] as const;

const traitItems = ({ archetype, traits }: Hidden): StatItem[] => [
	{ label: copy.gm.godMode.archetype, value: ARCHETYPE_LABEL[archetype] },
	...TRAITS.map(([key, label]) => ({
		label,
		value: traits[key].toFixed(DECIMALS),
	})),
];

const weightItems = ({ traits }: Hidden): StatItem[] =>
	POSITIONS.map(([key, label]) => ({
		label,
		value: traits.positional[key].toFixed(DECIMALS),
	}));

export const GodModePanel = ({ hidden }: { hidden: Hidden }) => (
	<Panel title={copy.gm.godMode.title} meta={copy.gm.godMode.meta}>
		<Stack gap="md">
			<KeyValues items={traitItems(hidden)} />
			<SectionHeading>{copy.gm.godMode.positional}</SectionHeading>
			<KeyValues items={weightItems(hidden)} />
		</Stack>
	</Panel>
);
