import { depth } from "./depth.ts";

export const teams = {
	teams: {
		type: "array",
		items: {
			type: "object",
			properties: {
				tid: {
					type: "integer",
				},
				cid: {
					type: "integer",
				},
				did: {
					type: "integer",
				},
				region: {
					type: "string",
				},
				name: {
					type: "string",
				},
				abbrev: {
					type: "string",
				},
				imgURL: {
					type: "string",
				},
				budget: {
					type: "object",
					properties: {
						ticketPrice: {
							type: "number",
							minimum: 0,
						},
						scouting: {
							type: "integer",
							minimum: 1,
							maximum: 100,
						},
						coaching: {
							type: "integer",
							minimum: 1,
							maximum: 100,
						},
						health: {
							type: "integer",
							minimum: 1,
							maximum: 100,
						},
						facilities: {
							type: "integer",
							minimum: 1,
							maximum: 100,
						},
					},
					required: [
						"ticketPrice",
						"scouting",
						"coaching",
						"health",
						"facilities",
					],
				},
				initialBudget: {
					type: "object",
					properties: {
						scouting: {
							type: "integer",
							minimum: 1,
							maximum: 100,
						},
						coaching: {
							type: "integer",
							minimum: 1,
							maximum: 100,
						},
						health: {
							type: "integer",
							minimum: 1,
							maximum: 100,
						},
						facilities: {
							type: "integer",
							minimum: 1,
							maximum: 100,
						},
					},
					required: ["scouting", "coaching", "health", "facilities"],
				},
				strategy: {},
				pop: {
					type: "number",
					minimum: 0,
				},
				stadiumCapacity: {
					type: "integer",
					minimum: 0,
				},
				colors: {
					type: "array",
					items: {
						type: "string",
					},
					maxItems: 3,
					minItems: 3,
				},
				retiredJerseyNumbers: {
					type: "array",
					items: {
						type: "object",
						properties: {
							number: {
								type: "string",
							},
							seasonRetired: {
								type: "number",
							},
							seasonTeamInfo: {
								type: "number",
							},
							pid: {
								type: "number",
							},
							name: {
								type: "string",
							},
							text: {
								type: "string",
							},
						},
						required: ["number", "seasonRetired", "seasonTeamInfo", "text"],
					},
				},
				srID: {
					type: "string",
				},
				seasons: {
					type: "array",
					items: {
						type: "object",
						properties: {
							tid: {
								type: "integer",
							},
							cid: {
								type: "integer",
							},
							did: {
								type: "integer",
							},
							region: {
								type: "string",
							},
							name: {
								type: "string",
							},
							abbrev: {
								type: "string",
							},
							imgURL: {
								type: "string",
							},
							season: {
								type: "integer",
							},
							gpHome: {
								type: "integer",
								minimum: 0,
							},
							att: {
								type: "integer",
								minimum: 0,
							},
							cash: {
								type: "number",
							},
							won: {
								type: "integer",
								minimum: 0,
							},
							lost: {
								type: "integer",
								minimum: 0,
							},
							tied: {
								type: "integer",
								minimum: 0,
							},
							otl: {
								type: "integer",
								minimum: 0,
							},
							wonHome: {
								type: "integer",
								minimum: 0,
							},
							lostHome: {
								type: "integer",
								minimum: 0,
							},
							tiedHome: {
								type: "integer",
								minimum: 0,
							},
							otlHome: {
								type: "integer",
								minimum: 0,
							},
							wonAway: {
								type: "integer",
								minimum: 0,
							},
							lostAway: {
								type: "integer",
								minimum: 0,
							},
							tiedAway: {
								type: "integer",
								minimum: 0,
							},
							otlAway: {
								type: "integer",
								minimum: 0,
							},
							wonDiv: {
								type: "integer",
								minimum: 0,
							},
							lostDiv: {
								type: "integer",
								minimum: 0,
							},
							tiedDiv: {
								type: "integer",
								minimum: 0,
							},
							otlDiv: {
								type: "integer",
								minimum: 0,
							},
							wonConf: {
								type: "integer",
								minimum: 0,
							},
							otlConf: {
								type: "integer",
								minimum: 0,
							},
							lostConf: {
								type: "integer",
								minimum: 0,
							},
							tiedConf: {
								type: "integer",
								minimum: 0,
							},
							lastTen: {
								type: "array",
								items: {
									enum: [-1, 0, 1, "OTL"],
								},
							},
							streak: {
								type: "integer",
							},
							playoffRoundsWon: {
								type: "integer",
								minimum: -1,
							},
							hype: {
								type: "number",
								minimum: 0,
								maximum: 1,
							},
							pop: {
								type: "number",
								minimum: 0,
							},
							stadiumCapacity: {
								type: "integer",
								minimum: 0,
							},
							revenues: {
								type: "object",
								properties: {
									luxuryTaxShare: {
										type: "number",
										minimum: 0,
									},
									merch: {
										type: "number",
										minimum: 0,
									},
									sponsor: {
										type: "number",
										minimum: 0,
									},
									ticket: {
										type: "number",
										minimum: 0,
									},
									nationalTv: {
										type: "number",
										minimum: 0,
									},
									localTv: {
										type: "number",
										minimum: 0,
									},
								},
								required: [
									"luxuryTaxShare",
									"merch",
									"sponsor",
									"ticket",
									"nationalTv",
									"localTv",
								],
							},
							expenses: {
								type: "object",
								properties: {
									salary: {
										type: "number",
										minimum: 0,
									},
									luxuryTax: {
										type: "number",
										minimum: 0,
									},
									minTax: {
										type: "number",
										minimum: 0,
									},
									scouting: {
										type: "number",
										minimum: 0,
									},
									coaching: {
										type: "number",
										minimum: 0,
									},
									health: {
										type: "number",
										minimum: 0,
									},
									facilities: {
										type: "number",
										minimum: 0,
									},
								},
								required: [
									"salary",
									"luxuryTax",
									"minTax",
									"scouting",
									"coaching",
									"health",
									"facilities",
								],
							},
							expenseLevels: {
								type: "object",
								properties: {
									scouting: {
										type: "number",
										minimum: 0,
									},
									coaching: {
										type: "number",
										minimum: 0,
									},
									health: {
										type: "number",
										minimum: 0,
									},
									facilities: {
										type: "number",
										minimum: 0,
									},
								},
								required: ["scouting", "coaching", "health", "facilities"],
							},
							payrollEndOfSeason: {
								type: "number",
							},
							ownerMood: {
								type: "object",
								properties: {
									wins: {
										type: "number",
									},
									playoffs: {
										type: "number",
									},
									money: {
										type: "number",
									},
								},
								required: ["wins", "playoffs", "money"],
							},
							numPlayersTradedAway: {
								type: "number",
								minimum: 0,
							},
							avgAge: {
								type: "number",
							},
							ovrStart: {
								type: "number",
							},
							ovrEnd: {
								type: "number",
							},
							note: {
								type: "string",
							},
							noteBool: {
								const: 1,
							},
						},
						required: ["season"],
					},
				},
				stats: {
					type: "array",
					items: {
						type: "object",
						properties: {},
					},
				},
				firstSeasonAfterExpansion: {
					type: "integer",
				},
				adjustForInflation: {
					type: "boolean",
				},
				disabled: {
					type: "boolean",
				},
				keepRosterSorted: {
					type: "boolean",
				},
				draftLottery: {
					oneOf: [
						{
							type: "object",
							properties: {
								type: {
									const: "cola",
								},
								chances: {
									type: "number",
								},
								optOut: {
									type: "boolean",
								},
							},
							required: ["type", "chances"],
						},
					],
				},
				...depth,
			},
			required: ["cid", "did", "region", "name", "abbrev"],
		},
	},
};
