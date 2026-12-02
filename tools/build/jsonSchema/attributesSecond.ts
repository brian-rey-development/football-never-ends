import { wrap } from "./helpers.ts";

export const attributesSecond = {
	inflationAvg: {
		type: "number",
	},
	inflationMax: {
		type: "number",
	},
	inflationMin: {
		type: "number",
	},
	inflationStd: {
		type: "number",
	},
	injuries: {
		type: "array",
		items: {
			type: "object",
			properties: {
				name: {
					type: "string",
				},
				frequency: {
					type: "number",
				},
				games: {
					type: "number",
				},
			},
			required: ["name", "frequency", "games"],
		},
	},
	injuryRate: {
		type: "number",
		minimum: 0,
	},
	lid: {
		type: "integer",
	},
	lowestDifficulty: {
		type: "number",
	},
	luxuryPayroll: {
		type: "number",
		minimum: 0,
	},
	luxuryTax: {
		type: "number",
		minimum: 0,
	},
	maxContract: {
		type: "number",
		minimum: 0,
	},
	maxContractLength: {
		type: "integer",
		minimum: 1,
	},
	maxRosterSize: {
		type: "integer",
		minimum: 0,
	},
	minContract: {
		type: "number",
		minimum: 0,
	},
	minContractLength: {
		type: "integer",
		minimum: 1,
	},
	minPayroll: {
		type: "number",
		minimum: 0,
	},
	minRetireAge: {
		type: "integer",
	},
	minRosterSize: {
		type: "integer",
		minimum: 0,
	},
	names: {
		type: "object",
		properties: {
			first: {},
			last: {},
		},
		required: ["first", "last"],
	},
	numWatchColors: {
		type: "integer",
	},
	otherTeamsWantToHire: {
		type: "boolean",
	},
	jerseyNumbers: {
		type: "object",
		properties: {
			default: {
				type: "object",
				additionalProperties: {
					type: "number",
					minimum: 0,
				},
			},
			positions: {
				type: "object",
				additionalProperties: {
					type: "object",
					additionalProperties: {
						type: "number",
						minimum: 0,
					},
				},
			},
		},
		required: ["default"],
	},
	playerBioInfo: {
		type: "object",
		properties: {
			countries: {
				type: "object",
			},
			default: {
				type: "object",
				properties: {
					colleges: {
						type: "object",
					},
					fractionSkipCollege: {
						type: "number",
					},
				},
			},
			frequencies: {
				type: "object",
			},
		},
	},
	playIn: {
		type: "boolean",
	},
	playerMoodTraits: {
		type: "boolean",
	},
	pointsFormula: wrap({
		type: "string",
	}),
	nextPhase: {
		// Shouldn't actually be null, but legacy
		anyOf: [
			{
				type: "integer",
			},
			{
				type: "null",
			},
		],
	},
	numDraftPicksCurrent: {
		type: "integer",
		minimum: 0,
	},
	numDraftRounds: {
		type: "integer",
		minimum: 0,
	},
	numGames: wrap({
		type: "integer",
		minimum: 0,
	}),
	numGamesDiv: {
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
	numGamesConf: {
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
	numGamesPlayoffSeries: wrap({
		type: "array",
		items: {
			type: "integer",
			minimum: 1,
		},
	}),
	numPlayoffByes: wrap({
		type: "integer",
		minimum: 0,
	}),
	numSeasonsFutureDraftPicks: {
		type: "integer",
		minimum: 0,
	},
	numTeams: {
		type: "integer",
		minimum: 0,
	},
	phase: {
		type: "integer",
		minimum: -2,
		maximum: 8,
	},
	playoffsByConf: {
		type: "boolean",
	},
	playoffsNumTeamsDiv: wrap({
		type: "integer",
		minimum: 0,
	}),
	playoffsReseed: {
		type: "boolean",
	},
	playersRefuseToNegotiate: {
		type: "boolean",
	},
	quarterLength: {
		type: "number",
		minimum: 0,
	},
	maxOvertimes: wrap({
		anyOf: [
			{
				type: "integer",
				minimum: 0,
			},
			{
				type: "null",
			},
		],
	}),
	maxOvertimesPlayoffs: wrap({
		anyOf: [
			{
				type: "integer",
				minimum: 0,
			},
			{
				type: "null",
			},
		],
	}),
	numPeriods: {
		type: "number",
		minimum: 0,
	},
	repeatSeason: {
		type: "object",
		properties: {
			type: {
				enum: ["playersAndRosters", "players"],
			},
			startingSeason: {
				type: "number",
			},
			players: {
				type: "object",
			},
		},

		required: ["type", "startingSeason"],
	},
	riggedLottery: {
		type: "array",
		items: {
			anyOf: [
				{
					type: "integer",
				},
				{
					type: "null",
				},
			],
		},
	},
	rookieContractLengths: {
		type: "array",
		items: {
			type: "integer",
		},
		minItems: 1,
	},
};
