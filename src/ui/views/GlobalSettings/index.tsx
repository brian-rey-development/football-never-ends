import type { View } from "@fne/contract";
import {
	Button,
	ButtonLink,
	CheckboxGroup,
	FormField,
	DecisionFlowLayout,
	Select,
	Stack,
	TextButton,
	Cluster,
} from "@fne/ui";
import { useId } from "react";
import { PHASE, PHASE_TEXT } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { AlertChoices } from "./AlertChoices.tsx";
import { Section } from "./Section.tsx";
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
	<Section title={T.panels.appearance}>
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
	</Section>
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
		<Section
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
		</Section>
	);
};

const StoragePanel = () => (
	<Section title={T.persistentStorage}>
		<Storage />
	</Section>
);

const SaveAction = ({ state, formId }: StateProps & { formId: string }) => (
	<Button
		variant="primary"
		type="submit"
		form={formId}
		disabled={!state.dirty}
		reason={copy.terms.unavailable.noChanges}
	>
		{T.save}
	</Button>
);

const GlobalSettings = (props: View<"globalSettings">) => {
	const state = useGlobalSettingsState(props);
	const formId = useId();
	return (
		<DecisionFlowLayout
			header={{
				title: T.title,
				meta: T.details,
				actions: <HeaderLinks />,
			}}
			actions={<SaveAction state={state} formId={formId} />}
		>
			<form
				id={formId}
				onSubmit={(event) => {
					event.preventDefault();
					void state.submit();
				}}
			>
				<Stack gap="lg">
					<Appearance state={state} />
					<RedirectChoices state={state} />
					<AlertChoices
						muted={state.choices.mutedAlerts}
						onChange={(muted) => state.change("mutedAlerts", muted)}
					/>
					<StoragePanel />
				</Stack>
			</form>
		</DecisionFlowLayout>
	);
};

export default GlobalSettings;
