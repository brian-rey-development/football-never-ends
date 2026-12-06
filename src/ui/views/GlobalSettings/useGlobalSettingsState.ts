import { useState } from "react";
import type { View } from "@fne/contract";
import { DEFAULT_PHASE_CHANGE_REDIRECTS } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { copy } from "../../copy.ts";
import {
	getMutedAlerts,
	setMutedAlerts,
	type AlertGroup,
} from "../../util/alertPrefs.ts";
import { safeLocalStorage } from "../../util/safeLocalStorage.ts";
import { showNotification } from "../../util/showNotification.ts";
import { setTheme } from "../../util/theme.ts";
import { toWorker } from "../../util/toWorker.ts";

export type Theme = "dark" | "light" | "default";
export type Units = "metric" | "us" | "default";
export type NameDisplay = "always" | "abbrev-small";

type Choices = {
	theme: Theme;
	units: Units;
	fullNames: NameDisplay;
	phaseChangeRedirects: Phase[];
	mutedAlerts: AlertGroup[];
};

export const parseTheme = (value: string | null): Theme =>
	value === "dark" || value === "light" ? value : "default";

export const parseUnits = (value: string | undefined): Units =>
	value === "metric" || value === "us" ? value : "default";

export const parseNameDisplay = (value: string): NameDisplay =>
	value === "always" ? "always" : "abbrev-small";

const initialChoices = (props: View<"globalSettings">): Choices => ({
	theme: parseTheme(safeLocalStorage.getItem("theme")),
	units: parseUnits(props.units),
	fullNames: props.fullNames ? "always" : "abbrev-small",
	phaseChangeRedirects: props.phaseChangeRedirects,
	mutedAlerts: getMutedAlerts(),
});

const save = async (props: View<"globalSettings">, choices: Choices) => {
	setTheme(choices.theme);
	setMutedAlerts(choices.mutedAlerts);
	await toWorker("main", "updateOptions", {
		fullNames: choices.fullNames === "always",
		phaseChangeRedirects: choices.phaseChangeRedirects,
		realPlayerPhotos: props.realPlayerPhotos,
		realTeamInfo: props.realTeamInfo,
		units: choices.units === "default" ? undefined : choices.units,
	});
};

export const useGlobalSettingsState = (props: View<"globalSettings">) => {
	const [choices, setChoices] = useState(() => initialChoices(props));
	const { dirty, setDirty } = useBlocker();

	const change = <Name extends keyof Choices>(
		name: Name,
		value: Choices[Name],
	) => {
		setChoices((previous) => ({ ...previous, [name]: value }));
		setDirty(true);
	};

	const submit = async () => {
		try {
			await save(props, choices);
			showNotification({
				type: "success",
				text: copy.globalSettings.updated,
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

	return {
		choices,
		dirty,
		change,
		submit,
		allRedirects: DEFAULT_PHASE_CHANGE_REDIRECTS,
	};
};

export type GlobalSettingsState = ReturnType<typeof useGlobalSettingsState>;
