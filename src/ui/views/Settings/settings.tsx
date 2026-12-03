import { copy } from "../../copy.ts";
import { CUSTOM_FORMS } from "./customForms.tsx";
import { SLOTS } from "./slots.tsx";
import {
	richLink,
	richText,
	type RichBlock,
	type RichValues,
} from "../../util/richText.tsx";
import { allStarSettings } from "./sections/allStar.ts";
import { challengeModesSettings } from "./sections/challengeModes.ts";
import { contractsSettings } from "./sections/contracts.ts";
import { draftSettings } from "./sections/draft.ts";
import { eventsSettings } from "./sections/events.ts";
import { financesSettings } from "./sections/finances.ts";
import { gameModesSettings } from "./sections/gameModes.ts";
import { gameSimulationSettings } from "./sections/gameSimulation.ts";
import { generalSettings } from "./sections/general.ts";
import { inflationSettings } from "./sections/inflation.ts";
import { injuriesSettings } from "./sections/injuries.ts";
import { newLeagueSettings } from "./sections/newLeague.ts";
import { playersSettings } from "./sections/players.ts";
import { playoffsSettings } from "./sections/playoffs.ts";
import { rookieContractsSettings } from "./sections/rookieContracts.ts";
import { scheduleSettings } from "./sections/schedule.ts";
import { standingsSettings } from "./sections/standings.ts";
import { teamMovementSettings } from "./sections/teamMovement.ts";
import { teamsSettings } from "./sections/teams.ts";
import { tendenciesSettings } from "./sections/tendencies.ts";
import { uiSettings } from "./sections/ui.ts";
import type { Setting, SettingSpec, Values } from "./types.ts";

export const descriptions = {
	difficulty: copy.settings.difficultyHelp,
};

type SettingText = {
	name: string;
	description?: string;
	long?: string | readonly RichBlock[];
	values?: Readonly<Record<string, string>>;
	links?: Readonly<Record<string, string>>;
};

const ITEMS: Readonly<Record<string, SettingText>> = copy.settings.items;

const textOf = (key: string): SettingText => {
	const item = ITEMS[key];
	if (!item) {
		throw new Error(`No text for the setting "${key}" in copy.settings.items`);
	}
	return item;
};

const placeholders = (spec: SettingSpec, item: SettingText): RichValues => ({
	...Object.fromEntries(
		Object.entries(spec.links ?? {}).map(([name, href]) => [
			name,
			richLink(item.links?.[name] ?? "", href),
		]),
	),
	...SLOTS[spec.key]?.(),
});

const optionValues = (
	options: readonly string[] | undefined,
	labels: SettingText["values"],
): Values | undefined =>
	options?.map((key) => ({ key, value: labels?.[key] ?? key }));

const toSetting = (spec: SettingSpec): Setting => {
	const { options, links, ...setting } = spec;
	const item = textOf(spec.key);
	const values = placeholders(spec, item);
	return {
		...setting,
		name: item.name,
		customForm: CUSTOM_FORMS[spec.key],
		description:
			spec.description ??
			(item.description === undefined
				? undefined
				: richText(item.description, values)),
		descriptionLong:
			spec.descriptionLong ??
			(item.long === undefined ? undefined : richText(item.long, values)),
		values: spec.values ?? optionValues(options, item.values),
	};
};

const SECTIONS: readonly (readonly SettingSpec[])[] = [
	newLeagueSettings,
	generalSettings,
	scheduleSettings,
	standingsSettings,
	playoffsSettings,
	allStarSettings,
	teamsSettings,
	playersSettings,
	draftSettings,
	injuriesSettings,
	financesSettings,
	contractsSettings,
	rookieContractsSettings,
	inflationSettings,
	gameSimulationSettings,
	tendenciesSettings,
	eventsSettings,
	teamMovementSettings,
	challengeModesSettings,
	gameModesSettings,
	uiSettings,
];

export const settings: Setting[] = SECTIONS.flat().map(toSetting);
