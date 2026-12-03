import { section } from "./section.ts";
import { copy } from "../../../copy.ts";
import type { GameAttributesLeague } from "../../../../common/types/gameAttributes.ts";
import { parseCurrencyFormat } from "../../../util/parseCurrencyFormat.ts";

export const uiSettings = section("UI", [
	{
		key: "fantasyPoints",
		type: "string",
		options: ["standard", "ppr", "halfPpr"],
	},
	{
		key: "hideDisabledTeams",
		type: "bool",
	},
	{
		key: "numWatchColors",
		type: "int",
		validator: (value) => {
			if (value < 1 || value > 8) {
				throw new Error(copy.settings.errors.watchColors);
			}
		},
	},
	{
		key: "alwaysShowCountry",
		type: "bool",
	},
	{
		key: "currencyFormat",
		type: "custom",
		parse: (value) => {
			const parsed = parseCurrencyFormat(value);
			if (parsed === undefined) {
				throw new Error(copy.settings.errors.currencyFormat);
			}

			return parsed;
		},
		stringify: (value: GameAttributesLeague["currencyFormat"]) => {
			return `${value[0]}x${value[1]}y${value[2]}`;
		},
	},
]);
