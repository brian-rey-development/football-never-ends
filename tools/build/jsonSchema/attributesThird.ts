import { wrap, zodJsonSchema } from "./helpers.ts";
import { awardSettingsSchema } from "../../../src/common/types/awards.ts";

export const attributesThird = {
	rookiesCanRefuse: {
		type: "boolean",
	},
	salaryCap: {
		type: "number",
		minimum: 0,
	},
	salaryCapType: {
		enum: ["hard", "none", "soft"],
	},
	saveOldBoxScores: {
		type: "object",
		properties: {
			pastSeasons: {
				anyOf: [
					{
						type: "integer",
						minimum: 0,
					},
					{
						const: "all",
					},
				],
			},
			pastSeasonsType: {
				enum: ["your", "all"],
			},
			note: {
				enum: ["your", "all"],
			},
			playoffs: {
				enum: ["your", "all"],
			},
			finals: {
				enum: ["your", "all"],
			},
			playerFeat: {
				enum: ["your", "all"],
			},
			clutchPlays: {
				enum: ["your", "all"],
			},
			allStar: {
				type: "string",
				const: "all",
			},
		},
		required: ["pastSeasons"],
	},
	season: {
		type: "integer",
	},
	shootoutRounds: wrap({
		type: "integer",
		minimum: 0,
	}),
	shootoutRoundsPlayoffs: {
		type: "integer",
		minimum: 0,
	},
	softCapTradeSalaryMatch: {
		type: "number",
		minimum: 0,
	},
	sonRate: {
		type: "number",
		minimum: 0,
	},
	spectator: {
		type: "boolean",
	},
	startingSeason: {
		type: "integer",
	},
	stopOnInjury: {
		type: "boolean",
	},
	stopOnInjuryGames: {
		type: "integer",
	},
	tiebreakers: {
		type: "array",
		minItems: 1,
	},
	otl: wrap({
		type: "boolean",
	}),
	thanosCooldownEnd: {
		type: "number",
	},
	tradeDeadline: {
		type: "number",
		minimum: 0,
		maximum: 1,
	},
	tragicDeathRate: {
		type: "number",
		minimum: 0,
	},
	tragicDeaths: {
		type: "array",
		items: {
			type: "object",
			properties: {
				reason: {
					type: "string",
				},
				frequency: {
					type: "number",
				},
			},
			required: ["reason", "frequency"],
		},
	},
	userTid: wrap({
		type: "integer",
	}),
	userTids: {
		type: "array",
		items: {
			type: "integer",
			minimum: 0,
		},
		minItems: 1,
	},
	weightFactor: {
		type: "number",
	},
	pace: {
		type: "number",
	},
	expansionDraft: {
		type: "object",
	},
	passFactor: {
		type: "number",
	},
	rushYdsFactor: {
		type: "number",
	},
	passYdsFactor: {
		type: "number",
	},
	completionFactor: {
		type: "number",
	},
	scrambleFactor: {
		type: "number",
	},
	sackFactor: {
		type: "number",
	},
	fumbleFactor: {
		type: "number",
	},
	intFactor: {
		type: "number",
	},
	fgAccuracyFactor: {
		type: "number",
	},
	fourthDownFactor: {
		type: "number",
	},
	onsideFactor: {
		type: "number",
	},
	onsideRecoveryFactor: {
		type: "number",
	},
	neutralSite: {
		enum: ["never", "finals", "playoffs"],
	},
	tradeProposalsSeed: {
		type: "integer",
	},
	currencyFormat: {
		type: "array",
		items: [
			{
				type: "string",
			},
			{
				enum: [".", ","],
			},
			{
				type: "string",
			},
		],
		minItems: 3,
		maxItems: 3,
	},
	overtimeLength: {
		type: "number",
		minimum: 0,
	},
	overtimeLengthPlayoffs: {
		anyOf: [
			{
				type: "integer",
				minimum: 0,
			},
			{
				type: "null",
			},
		],
	},
	forceHistoricalRosters: {
		type: "boolean",
	},
	scrimmageTouchbackKickoff: {
		type: "number",
		minimum: 1,
		maximum: 99,
	},
	twoPointConversions: {
		type: "boolean",
	},
	footballOvertime: {
		enum: ["suddenDeath", "exceptFg", "bothPossess"],
	},
	footballOvertimePlayoffs: {
		enum: ["suddenDeath", "exceptFg", "bothPossess"],
	},
	fakeAgeProb: {
		type: "number",
		minimum: 0,
		maximum: 1,
	},
	awards: zodJsonSchema(awardSettingsSchema),
};
