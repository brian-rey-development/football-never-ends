import { copy } from "../../copy.ts";
import { useState } from "react";
import {
	Button,
	Cluster,
	FormField,
	FormGrid,
	Icon,
	Select,
	Stack,
	Text,
} from "@fne/ui";
import type { Settings } from "../../../common/settingsTypes.ts";
import { helpers } from "../../util/helpers.ts";
import { getSettingsShown } from "../Settings/getSettingsShown.ts";
import { settings } from "../Settings/settings.tsx";
import SettingsForm from "../Settings/SettingsForm.tsx";
import type { Key } from "../Settings/types.ts";
import { type EditProps, gameAttributeName } from "./common.tsx";

// When these are changed in the normal league settings form, more is done than just setting the value. That is not supported by scheduled events.
const UNSUPPORTED_KEYS = new Set<Key>([
	"forceHistoricalRosters",
	"repeatSeason",
]);

// showOnlyIf is for settings that only apply in a new league
const supportedSettings = settings.filter(
	(setting) =>
		!UNSUPPORTED_KEYS.has(setting.key) &&
		(!setting.showOnlyIf || setting.showOnlyIf({})),
);

// Includes hidden settings that are edited in the form for another setting
const supportedKeys = new Set<string>(
	supportedSettings.flatMap((setting) =>
		setting.partners ? [setting.key, ...setting.partners] : setting.key,
	),
);

const EditGameAttributes = ({
	confs,
	event,
	initialSettings,
	onCancel,
	seasonPhaseInvalid,
	onSave,
	setError,
	numActiveTeams,
}: EditProps<"gameAttributes"> & {
	initialSettings: Settings;

	// Number of active teams at the end of this season/phase, after any expansion draft or contraction
	numActiveTeams: number;
}) => {
	const [settingsShown, setSettingsShown] = useState<Key[]>(() => {
		if (!event) {
			return [];
		}

		return getSettingsShown(
			Object.keys(event.info).filter((key) => supportedKeys.has(key)),
		);
	});

	// Scheduled events can change things that are not in the settings form, like conferences and divisions. Those can't be edited here, but they can be kept or removed.
	const [otherKeys, setOtherKeys] = useState(() => {
		if (!event) {
			return [];
		}

		return helpers.keys(event.info).filter((key) => !supportedKeys.has(key));
	});

	const [initialSettingsWithEvent] = useState(() => {
		const output = {
			...initialSettings,
		};

		if (event) {
			for (const key of helpers.keys(event.info)) {
				if (supportedKeys.has(key)) {
					Object.assign(output, { [key]: event.info[key] });
				}
			}
		}

		return output;
	});

	// Validate against the league as it will be when this event happens, since other scheduled events (like an expansion draft) could change it
	const initialSettingsAtEvent = {
		...initialSettingsWithEvent,
		confs,
		numActiveTeams,
	};

	const options = Array.from(
		Map.groupBy(
			supportedSettings.filter(
				(setting) => !setting.hidden && !settingsShown.includes(setting.key),
			),
			(row) => row.category,
		),
	).map(([category, catSettings]) => ({
		label: category,
		options: catSettings.map((setting) => ({
			label: setting.name,
			value: setting.key,
		})),
	}));

	return (
		<Stack>
			<FormGrid columns={2}>
				<FormField label={copy.scheduledEvents.gameAttributes.field}>
					<Select
						aria-label={copy.scheduledEvents.gameAttributes.field}
						value=""
						onChange={(event) => {
							const setting = supportedSettings.find(
								(setting) => setting.key === event.target.value,
							);
							if (setting) {
								setSettingsShown((shown) => [...shown, setting.key]);

								// In case the error was about no settings being selected
								setError(undefined);
							}
						}}
					>
						<option value="" disabled>
							{copy.scheduledEvents.gameAttributes.placeholder}
						</option>
						{options.map((group) => (
							<optgroup key={group.label} label={group.label}>
								{group.options.map((option) => (
									<option key={option.value} value={option.value}>
										{option.label}
									</option>
								))}
							</optgroup>
						))}
					</Select>
				</FormField>
			</FormGrid>

			{otherKeys.length > 0 ? (
				<Stack gap="xs">
					<Text tone="sub">
						{copy.scheduledEvents.gameAttributes.unknownFields}
					</Text>
					{otherKeys.map((key) => (
						<Cluster key={key}>
							{gameAttributeName(key)}
							<Button
								variant="quiet"
								title={copy.scheduledEvents.gameAttributes.remove}
								aria-label={copy.scheduledEvents.gameAttributes.remove}
								onClick={() => {
									setOtherKeys((keys) => keys.filter((key2) => key2 !== key));
								}}
							>
								<Icon name="close" />
							</Button>
						</Cluster>
					))}
				</Stack>
			) : null}

			<SettingsForm
				onSave={async (output) => {
					const info: Parameters<typeof onSave>[0] = {};

					if (event) {
						for (const key of otherKeys) {
							Object.assign(info, { [key]: event.info[key] });
						}
					}

					for (const key of helpers.keys(output)) {
						// godMode and godModeInPast are always included by SettingsForm
						if (supportedKeys.has(key)) {
							Object.assign(info, { [key]: output[key] });
						}
					}

					if (Object.keys(info).length === 0) {
						setError(copy.scheduledEvents.gameAttributes.selectOne);
						return;
					}

					await onSave(info);
				}}
				onCancel={onCancel}
				onCancelDefaultSetting={(key) => {
					setSettingsShown((shown) => shown.filter((key2) => key2 !== key));
				}}
				saveDisabled={seasonPhaseInvalid}
				saveText={copy.buttons.save}
				initialSettings={initialSettingsAtEvent}
				settingsShown={settingsShown}
				hideShortcuts
				hideGodModeToggle
				alwaysShowGodModeSettings
				isInsideModal
				// Only some settings are in the form, so validation needs initialSettings for the rest
				defaultNewLeagueSettings
			/>
		</Stack>
	);
};

export default EditGameAttributes;
