import { wrap } from "./helpers.ts";

export const attributesFirst = {
	aiJerseyRetirement: {
		type: "boolean",
	},
	aiTradesFactor: {
		type: "number",
	},
	allStarGame: {
		anyOf: [
			{
				type: "number",
			},
			{
				type: "null",
			},
		],
	},
	allStarNum: {
		type: "number",
	},
	allStarType: {
		enum: ["draft", "byConf", "top"],
	},
	alwaysShowCountry: {
		type: "boolean",
	},
	autoExpand: {
		type: "object",
		properties: {
			phase: {
				const: "vote",
			},
			abbrevs: {
				type: "array",
				items: {
					type: "string",
				},
			},
		},
		required: ["phase", "abbrevs"],
	},
	autoExpandProb: {
		type: "number",
		minimum: 0,
		maximum: 1,
	},
	autoExpandNumTeams: {
		type: "integer",
		minimum: 1,
	},
	autoExpandMaxNumTeams: {
		type: "integer",
		minimum: 1,
	},
	autoExpandGeo: {
		enum: ["naFirst", "naOnly", "any"],
	},
	autoRelocate: {
		type: "object",
		properties: {
			phase: {
				const: "vote",
			},
			tid: {
				type: "integer",
				minimum: 0,
			},
			abbrev: {
				type: "string",
			},
			realigned: {
				type: "array",
				items: {
					type: "array",
					items: {
						type: "integer",
						minimum: 0,
					},
				},
			},
		},
		required: ["phase", "tid", "abbrev"],
	},
	autoRelocateProb: {
		type: "number",
		minimum: 0,
		maximum: 1,
	},
	autoRelocateGeo: {
		enum: ["naFirst", "naOnly", "any"],
	},
	autoRelocateRealign: {
		type: "boolean",
	},
	autoRelocateRebrand: {
		type: "boolean",
	},
	brotherRate: {
		type: "number",
		minimum: 0,
	},
	budget: {
		type: "boolean",
	},
	challengeNoDraftPicks: {
		type: "boolean",
	},
	challengeNoFreeAgents: {
		type: "boolean",
	},
	challengeNoRatings: {
		type: "boolean",
	},
	challengeNoTrades: {
		type: "boolean",
	},
	challengeLoseBestPlayer: {
		type: "boolean",
	},
	challengeFiredLuxuryTax: {
		type: "boolean",
	},
	challengeFiredMissPlayoffs: {
		type: "boolean",
	},
	challengeSisyphusMode: {
		type: "boolean",
	},
	challengeThanosMode: {
		anyOf: [
			{
				type: "boolean",
			},
			{
				type: "number",
			},
		],
	},
	confs: wrap({
		type: "array",
		minItems: 1,
		items: {
			$ref: "#/definitions/conf",
		},
	}),
	daysLeft: {
		type: "integer",
		minimum: 0,
	},
	defaultStadiumCapacity: {
		type: "integer",
		minimum: 0,
	},

	difficulty: {
		type: "number",
	},
	divs: wrap({
		type: "array",
		minItems: 1,
		items: {
			$ref: "#/definitions/div",
		},
	}),
	draftAges: {
		type: "array",
		items: {
			type: "integer",
		},
		minItems: 2,
		maxItems: 2,
	},
	draftPickAutoContract: {
		type: "boolean",
	},
	draftPickAutoContractPercent: {
		type: "number",
		minimum: 0,
	},
	draftPickAutoContractRounds: {
		type: "integer",
		minimum: 0,
	},
	draftType: {
		enum: [
			"nba1994",
			"nba2019",
			"noLottery",
			"noLotteryReverse",
			"random",
			"nba1990",
			"randomLotteryFirst3",
			"randomLottery",
			"coinFlip",
			"freeAgents",
			"nhl2017",
			"nhl2021",
			"mlb2022",
			"custom",
			"cola",
		],
	},
	draftLotteryCustomChances: {
		type: "array",
		items: {
			type: "integer",
			minimum: 0,
		},
	},
	draftLotteryCustomNumPicks: {
		type: "integer",
		minimum: 0,
	},
	equalizeRegions: {
		type: "boolean",
	},
	fantasyPoints: {
		type: "string",
		enum: ["standard", "ppr", "halfPpr"],
	},
	forceRetireAge: {
		type: "integer",
	},
	forceRetireSeasons: {
		type: "integer",
	},
	foulRateFactor: {
		type: "number",
	},
	gameOver: {
		type: "boolean",
	},
	gender: {
		enum: ["female", "male"],
	},
	godMode: {
		type: "boolean",
	},
	godModeInPast: {
		type: "boolean",
	},
	goatFormula: {
		type: "string",
	},
	goatSeasonFormula: {
		type: "string",
	},
	gracePeriodEnd: {
		type: "integer",
	},
	groupScheduleSeries: {
		type: "boolean",
	},
	heightFactor: {
		type: "number",
	},
	hideDisabledTeams: {
		type: "boolean",
	},
	hofFactor: {
		type: "number",
	},
	homeCourtAdvantage: {
		type: "number",
	},
};
