import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const draftSettings = section("Draft", [
	{
		key: "collegeLeague",
		type: "bool",
	},
	{
		key: "draftType",
		godModeRequired: "existingLeagueOnly",
		type: "string",
		options: [
			"nba2019",
			"nba1994",
			"nba1990",
			"nhl2017",
			"nhl2021",
			"mlb2022",
			"randomLotteryFirst3",
			"randomLottery",
			"coinFlip",
			"random",
			"noLottery",
			"noLotteryReverse",
			"custom",
			"freeAgents",
			"cola",
		],
	},
	{
		key: "draftLotteryCustomNumPicks",
		godModeRequired: "existingLeagueOnly",
		type: "int",
		validator: (value) => {
			if (value < 1) {
				throw new Error(copy.settings.errors.belowOneStrict);
			}
		},
	},
	{
		key: "draftLotteryCustomChances",
		godModeRequired: "existingLeagueOnly",
		type: "jsonString",
		validator: (value) => {
			if (!Array.isArray(value)) {
				throw new Error(copy.settings.errors.notArray);
			}
			for (const num of value) {
				if (!Number.isInteger(num)) {
					throw new Error(copy.settings.errors.notIntegers);
				}
				if (num < 0) {
					throw new Error(copy.settings.errors.valuesBelowZero);
				}
			}
		},
	},
	{
		key: "numSeasonsFutureDraftPicks",
		godModeRequired: "existingLeagueOnly",
		type: "int",
		validator: (value) => {
			if (value < 0) {
				throw new Error(copy.settings.errors.belowZero);
			}
		},
	},
	{
		key: "numDraftRounds",
		godModeRequired: "existingLeagueOnly",
		type: "int",
		validator: (value) => {
			if (value < 0) {
				throw new Error(copy.settings.errors.belowZero);
			}
		},
	},
	{
		key: "draftAges",
		godModeRequired: "always",
		type: "jsonString",
		validator: (value) => {
			if (!Array.isArray(value)) {
				throw new Error(copy.settings.errors.notArray);
			}
			if (value.length !== 2) {
				throw new Error(copy.settings.errors.needTwoNumbers);
			}
			if (value[0] > value[1]) {
				throw new Error(copy.settings.errors.maxAge);
			}
			for (const num of value) {
				if (!Number.isInteger(num)) {
					throw new Error(copy.settings.errors.notIntegers);
				}
			}
		},
	},
]);
