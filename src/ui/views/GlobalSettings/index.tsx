import { useState, type ChangeEvent, type SubmitEvent } from "react";
import { copy } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import Storage from "./Storage.tsx";
import { AlertChoices } from "./AlertChoices.tsx";
import { getMutedAlerts, setMutedAlerts } from "../../util/alertPrefs.ts";
import type { View } from "@fne/contract";
import {
	DEFAULT_PHASE_CHANGE_REDIRECTS,
	PHASE,
	PHASE_TEXT,
} from "../../../common/constants.ts";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { HelpPopover } from "../../components/HelpPopover.tsx";
import { safeLocalStorage } from "../../util/safeLocalStorage.ts";
import { setTheme } from "../../util/theme.ts";
import { ButtonLink, EntityHeader, Page } from "@fne/ui";

const T = copy.globalSettings;

const SettingsLinks = () => (
	<>
		<ButtonLink href="/settings/default">{T.defaultLeagueSettings}</ButtonLink>
		{window.mobile ? null : (
			<ButtonLink href="/settings/keyboard">{T.keyboardShortcuts}</ButtonLink>
		)}
	</>
);

const GlobalSettings = (props: View<"globalSettings">) => {
	const [state, setState] = useState(() => {
		const themeLocalStorage = safeLocalStorage.getItem("theme");
		let theme: "dark" | "light" | "default";
		if (themeLocalStorage === "dark") {
			theme = "dark";
		} else if (themeLocalStorage === "light") {
			theme = "light";
		} else {
			theme = "default";
		}

		let units: "metric" | "us" | "default";
		if (props.units === "metric") {
			units = "metric";
		} else if (props.units === "us") {
			units = "us";
		} else {
			units = "default";
		}

		const fullNames = props.fullNames ? "always" : ("abbrev-small" as const);

		return {
			fullNames,
			mutedAlerts: getMutedAlerts(),
			phaseChangeRedirects: props.phaseChangeRedirects,
			realPlayerPhotos: props.realPlayerPhotos,
			realTeamInfo: props.realTeamInfo,
			theme,
			units,
		};
	});

	const { setDirty } = useBlocker();

	const handleChange =
		(name: string) =>
		(event: ChangeEvent<HTMLSelectElement | HTMLTextAreaElement>) => {
			const value = event.target.value;
			setState((state2) => ({
				...state2,
				[name]: value,
			}));
			setDirty(true);
		};

	const handleFormSubmit = async (event: SubmitEvent) => {
		event.preventDefault();

		setTheme(state.theme);
		setMutedAlerts(state.mutedAlerts);

		const units = state.units === "default" ? undefined : state.units;
		try {
			await toWorker("main", "updateOptions", {
				fullNames: state.fullNames === "always",
				phaseChangeRedirects: state.phaseChangeRedirects,
				realPlayerPhotos: state.realPlayerPhotos,
				realTeamInfo: state.realTeamInfo,
				units,
			});
			showNotification({
				type: "success",
				text: T.updated,
			});
			setDirty(false);
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
		}
	};

	useTitleBar({
		title: T.title,
		hideBar: true,
	});

	const phaseChangeRedirects = DEFAULT_PHASE_CHANGE_REDIRECTS.map((phase) => {
		let label;
		if (phase === PHASE.REGULAR_SEASON) {
			label = T.redirectPreview;
		} else if (phase === PHASE.DRAFT_LOTTERY) {
			label = T.redirectSummary;
		} else {
			label = helpers.upperCaseFirstLetter(PHASE_TEXT[phase]);
		}

		return {
			phase,
			label,
			checked: state.phaseChangeRedirects.includes(phase),
		};
	});

	const form = (
		<form onSubmit={handleFormSubmit}>
			<div className="row">
				<div className="col-sm-3 col-6 mb-3">
					<label className="form-label" htmlFor="options-color-scheme">
						{T.colorScheme}
					</label>
					<select
						id="options-color-scheme"
						className="form-select"
						onChange={handleChange("theme")}
						value={state.theme}
					>
						<option value="default">{T.themeOptions.default}</option>
						<option value="light">{T.themeOptions.light}</option>
						<option value="dark">{T.themeOptions.dark}</option>
					</select>
				</div>
				<div className="col-sm-3 col-6 mb-3">
					<label className="form-label" htmlFor="options-units">
						{T.units}
					</label>
					<select
						id="options-units"
						className="form-select"
						onChange={handleChange("units")}
						value={state.units}
					>
						<option value="default">{T.unitsOptions.default}</option>
						<option value="us">{T.unitsOptions.us}</option>
						<option value="metric">{T.unitsOptions.metric}</option>
					</select>
				</div>
				<div className="col-sm-3 col-6 mb-3">
					<label className="form-label" htmlFor="options-fullNames">
						{T.playerNameDisplay}
					</label>
					<select
						id="options-fullNames"
						className="form-select"
						onChange={handleChange("fullNames")}
						value={state.fullNames}
					>
						<option value="abbrev-small">{T.nameOptions.abbrevSmall}</option>
						<option value="always">{T.nameOptions.always}</option>
					</select>
				</div>
				<div
					className="col-sm-3 col-6 mb-3"
					role="group"
					aria-labelledby="options-phaseChangeRedirects"
				>
					<div className="form-label" id="options-phaseChangeRedirects">
						{T.autoRedirect}{" "}
						<HelpPopover title={T.autoRedirect}>
							<p>{T.autoRedirectHelp}</p>
						</HelpPopover>
					</div>
					{phaseChangeRedirects.map(({ checked, label, phase }) => (
						<div key={phase} className="form-check">
							<input
								className="form-check-input"
								type="checkbox"
								id={`options-phaseChangeRedirects-${phase}`}
								checked={checked}
								onChange={() => {
									let phaseChangeRedirects;
									if (checked) {
										phaseChangeRedirects = state.phaseChangeRedirects.filter(
											(phase2) => phase2 !== phase,
										);
									} else {
										phaseChangeRedirects = [
											...state.phaseChangeRedirects,
											phase,
										];
									}

									setState({
										...state,
										phaseChangeRedirects,
									});
								}}
							/>
							<label
								className="form-check-label"
								htmlFor={`options-phaseChangeRedirects-${phase}`}
							>
								{label}
							</label>
						</div>
					))}
					<div className="mt-1">
						<button
							className="btn btn-link p-0"
							type="button"
							onClick={() => {
								setState({
									...state,
									phaseChangeRedirects: DEFAULT_PHASE_CHANGE_REDIRECTS,
								});
							}}
						>
							{T.all}
						</button>{" "}
						|{" "}
						<button
							className="btn btn-link p-0"
							type="button"
							onClick={() => {
								setState({
									...state,
									phaseChangeRedirects: [],
								});
							}}
						>
							{T.none}
						</button>
					</div>
				</div>
				<AlertChoices
					muted={state.mutedAlerts}
					onChange={(mutedAlerts) => {
						setState({ ...state, mutedAlerts });
						setDirty(true);
					}}
				/>
				<div className="col-sm-3 col-6 mb-3">
					<div className="form-label">{T.persistentStorage}</div>
					<Storage />
				</div>
			</div>

			<button className="btn btn-primary mt-3">{T.save}</button>
		</form>
	);

	return (
		<Page>
			<EntityHeader
				title={T.title}
				details={[T.details]}
				actions={<SettingsLinks />}
			/>
			<div className="ds-form-panel ds-settings">{form}</div>
		</Page>
	);
};

export default GlobalSettings;
