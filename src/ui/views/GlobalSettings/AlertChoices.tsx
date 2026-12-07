import { CheckboxGroup, Cluster, TextButton } from "@fne/ui";
import { copy } from "../../copy.ts";
import { ALERT_GROUP_KEYS, type AlertGroup } from "../../util/alertPrefs.ts";
import { Section } from "./Section.tsx";

type Props = {
	muted: readonly AlertGroup[];
	onChange: (muted: AlertGroup[]) => void;
};

const OPTIONS = ALERT_GROUP_KEYS.map((group) => ({
	id: group,
	label: copy.alerts.groups[group],
}));

const AllOrNone = ({ onChange }: Pick<Props, "onChange">) => (
	<Cluster gap="sm">
		<TextButton onClick={() => onChange([])}>{copy.alerts.all}</TextButton>
		<TextButton onClick={() => onChange([...ALERT_GROUP_KEYS])}>
			{copy.alerts.none}
		</TextButton>
	</Cluster>
);

const shownGroups = (muted: readonly AlertGroup[]) =>
	ALERT_GROUP_KEYS.filter((group) => !muted.includes(group));

// Which kinds of pop-up show during the season, saved in this browser for every league
export const AlertChoices = ({ muted, onChange }: Props) => (
	<Section
		title={copy.alerts.title}
		tip={copy.alerts.tip}
		actions={<AllOrNone onChange={onChange} />}
	>
		<CheckboxGroup
			label={copy.alerts.title}
			options={OPTIONS}
			value={shownGroups(muted)}
			onChange={(shown) =>
				onChange(ALERT_GROUP_KEYS.filter((group) => !shown.includes(group)))
			}
		/>
	</Section>
);
