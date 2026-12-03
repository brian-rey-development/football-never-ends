import { section } from "./section.ts";
import { DIFFICULTY } from "../../../../common/constants.ts";
import type { State } from "../types.ts";
import { cleanGmName } from "../../../../common/userGm.ts";
import { copy } from "../../../copy.ts";
import type { GameAttributesLeague } from "../../../../common/types/gameAttributes.ts";

const requireGmName = (value: string) => {
	if (cleanGmName(value) === "") {
		throw new Error(copy.userGm.nameRequired);
	}
};

export const generalSettings = section("General", [
	{
		key: "gmFirstName",
		type: "string",
		description: copy.userGm.tip,
		showOnlyIf: ({ newLeague }) => !newLeague,
		validator: requireGmName,
	},
	{
		key: "gmLastName",
		type: "string",
		showOnlyIf: ({ newLeague }) => !newLeague,
		validator: requireGmName,
	},
	{
		key: "gmGender",
		type: "string",
		showOnlyIf: ({ newLeague }) => !newLeague,
		values: [
			{ key: "male", value: copy.userGm.genders.male },
			{ key: "female", value: copy.userGm.genders.female },
		],
	},
	{
		key: "gmFaceSeed",
		type: "int",
		showOnlyIf: ({ newLeague }) => !newLeague,
	},
	{
		key: "difficulty",
		links: { achievements: "/achievements" },
		type: "floatValuesOrCustom",
		options: [
			String(DIFFICULTY.Easy),
			String(DIFFICULTY.Normal),
			String(DIFFICULTY.Hard),
			String(DIFFICULTY.Insane),
		],
	},
	{
		key: "stopOnInjury",
		type: "bool",
		hidden: true,
	},
	{
		key: "saveOldBoxScores",
		type: "custom",
		stringify: (
			value: GameAttributesLeague["saveOldBoxScores"],
		): State["saveOldBoxScores"] => {
			return {
				...value,
				pastSeasons: String(value.pastSeasons),
			};
		},
		parse: (
			value: State["saveOldBoxScores"],
		): GameAttributesLeague["saveOldBoxScores"] => {
			let pastSeasons: "all" | number;
			if (value.pastSeasons === "all") {
				pastSeasons = "all";
			} else {
				pastSeasons = Number.parseInt(value.pastSeasons);
				if (Number.isNaN(pastSeasons) || pastSeasons < 0) {
					throw new Error(copy.settings.errors.invalidSeasons);
				}
			}

			return {
				...value,
				pastSeasons,
			};
		},
	},
]);
