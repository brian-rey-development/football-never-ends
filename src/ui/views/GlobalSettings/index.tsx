import type { View } from "@fne/contract";
import {
	Button,
	ButtonLink,
	CheckboxGroup,
	FormField,
	Grid,
	GridColumn,
	Page,
	PageHeader,
	Panel,
	SaveBar,
	Select,
	Stack,
	TextButton,
	Cluster,
} from "@fne/ui";
import { PHASE, PHASE_TEXT } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { AlertChoices } from "./AlertChoices.tsx";
import Storage from "./Storage.tsx";
import {
	parseNameDisplay,
	parseTheme,
	parseUnits,
	useGlobalSettingsState,
	type GlobalSettingsState,
} from "./useGlobalSettingsState.ts";

const T = copy.globalSettings;

const HeaderLinks = () => (
	<>
		<ButtonLink href="/settings/default">{T.defaultLeagueSettings}</ButtonLink>
		{window.mobile ? null : (
			<ButtonLink href="/settings/keyboard">{T.keyboardShortcuts}</ButtonLink>
		)}
	</>
);

type StateProps = { state: GlobalSettingsState };

const Appearance = ({ state }: StateProps) => (
	<Panel title={T.panels.appearance}>
		<Stack gap="md">
			<FormField label={T.colorScheme} htmlFor="options-color-scheme">
				<Select
					id="options-color-scheme"
					value={state.choices.theme}
					onChange={(e) => state.change("theme", parseTheme(e.target.value))}
				>
					<option value="default">{T.themeOptions.default}</option>
					<option value="light">{T.themeOptions.light}</option>
					<option value="dark">{T.themeOptions.dark}</option>
				</Select>
			</FormField>
			<FormField label={T.units} htmlFor="options-units">
				<Select
					id="options-units"
					value={state.choices.units}
					onChange={(e) => state.change("units", parseUnits(e.target.value))}
				>
					<option value="default">{T.unitsOptions.default}</option>
					<option value="us">{T.unitsOptions.us}</option>
					<option value="metric">{T.unitsOptions.metric}</option>
				</Select>
			</FormField>
			<FormField label={T.playerNameDisplay} htmlFor="options-fullNames">
				<Select
					id="options-fullNames"
					value={state.choices.fullNames}
					onChange={(e) =>
						state.change("fullNames", parseNameDisplay(e.target.value))
					}
				>
					<option value="abbrev-small">{T.nameOptions.abbrevSmall}</option>
					<option value="always">{T.nameOptions.always}</option>
				</Select>
			</FormField>
		</Stack>
	</Panel>
);

const redirectLabel = (phase: Phase) => {
	if (phase === PHASE.REGULAR_SEASON) {
		return T.redirectPreview;
	}
	if (phase === PHASE.DRAFT_LOTTERY) {
		return T.redirectSummary;
	}
	return helpers.upperCaseFirstLetter(PHASE_TEXT[phase]);
};

const RedirectChoices = ({ state }: StateProps) => {
	const options = state.allRedirects.map((phase) => ({
		id: String(phase),
		label: redirectLabel(phase),
	}));
	return (
		<Panel
			title={T.autoRedirect}
			tip={T.autoRedirectHelp}
			actions={
				<Cluster gap="sm">
					<TextButton
						onClick={() =>
							state.change("phaseChangeRedirects", state.allRedirects)
						}
					>
						{T.all}
					</TextButton>
					<TextButton onClick={() => state.change("phaseChangeRedirects", [])}>
						{T.none}
					</TextButton>
				</Cluster>
			}
		>
			<CheckboxGroup
				label={T.autoRedirect}
				options={options}
				value={state.choices.phaseChangeRedirects.map(String)}
				onChange={(ids) =>
					state.change(
						"phaseChangeRedirects",
						state.allRedirects.filter((phase) => ids.includes(String(phase))),
					)
				}
			/>
		</Panel>
	);
};

const StoragePanel = () => (
	<Panel title={T.persistentStorage}>
		<Storage />
	</Panel>
);

const SaveActions = ({ state }: StateProps) => (
	<SaveBar status={state.dirty ? T.status.dirty : T.status.clean}>
		<Button
			variant="primary"
			type="submit"
			disabled={!state.dirty}
			reason={copy.terms.unavailable.noChanges}
		>
			{T.save}
		</Button>
	</SaveBar>
);

const GlobalSettings = (props: View<"globalSettings">) => {
	const state = useGlobalSettingsState(props);
	return (
		<Page>
			<PageHeader title={T.title} meta={T.details} actions={<HeaderLinks />} />
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void state.submit();
				}}
			>
				<Grid>
					<GridColumn span={6}>
						<Appearance state={state} />
						<StoragePanel />
					</GridColumn>
					<GridColumn span={6}>
						<RedirectChoices state={state} />
						<AlertChoices
							muted={state.choices.mutedAlerts}
							onChange={(muted) => state.change("mutedAlerts", muted)}
						/>
					</GridColumn>
				</Grid>
				<SaveActions state={state} />
			</form>
		</Page>
	);
};

export default GlobalSettings;
