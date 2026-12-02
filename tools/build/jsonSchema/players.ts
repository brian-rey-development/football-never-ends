import { zodJsonSchema } from "./helpers.ts";
import { playerAwardSchema } from "../../../src/common/types/awards.ts";
import { genRatings } from "./ratings.ts";

export const players = {
	players: {
		type: "array",
		items: {
			type: "object",
			properties: {
				awards: {
					type: "array",
					items: zodJsonSchema(playerAwardSchema),
				},
				born: {
					type: "object",
					properties: {
						year: {
							type: "integer",
						},
						loc: {
							type: "string",
						},
					},
					required: ["year", "loc"],
				},
				college: {
					type: "string",
				},
				contractDemand: {
					$ref: "#/definitions/playerContract",
				},
				contracts: {
					type: "array",
					items: {
						$ref: "#/definitions/contract",
					},
				},
				customMoodItems: {
					type: "array",
					items: {
						type: "object",
						properties: {
							amount: {
								type: "number",
							},
							text: {
								type: "string",
							},
							tid: {
								type: "integer",
							},
						},
						required: ["amount", "text"],
					},
				},
				diedYear: {
					type: "integer",
				},
				draft: {
					type: "object",
					properties: {
						round: {
							type: "integer",
						},
						pick: {
							type: "integer",
						},
						tid: {
							type: "integer",
						},
						originalTid: {
							type: "integer",
						},
						year: {
							type: "integer",
						},
						pot: {
							type: "integer",
						},
						ovr: {
							type: "integer",
						},
						skills: {
							type: "array",
							items: {
								$ref: "#/definitions/playerSkill",
							},
						},
					},
					required: ["year"],
				},
				face: {},
				firstName: {
					type: "string",
				},
				gamesUntilTradable: {
					type: "integer",
				},
				hgt: {
					type: "number",
				},
				hof: {
					const: 1,
				},
				imgURL: {
					type: "string",
				},
				injuries: {
					type: "array",
					items: {
						type: "object",
						properties: {
							season: {
								type: "integer",
							},
							games: {
								type: "integer",
							},
							type: {
								type: "string",
							},
							ovrDrop: {
								type: "integer",
							},
							potDrop: {
								type: "integer",
							},
						},
						required: ["season", "games", "type"],
					},
				},
				injury: {
					$ref: "#/definitions/playerInjury",
				},
				jerseyNumber: {
					type: "string",
				},
				lastName: {
					type: "string",
				},
				moodTraits: {
					type: "array",
					items: {
						enum: ["F", "L", "$", "W"],
					},
				},
				name: {
					type: "string",
				},
				note: {
					type: "string",
				},
				noteBool: {
					const: 1,
				},
				numDaysFreeAgent: {
					type: "integer",
					minimum: 0,
				},
				// Derived from contracts, so it's ignored when importing
				owedByTids: {
					type: "array",
					items: {
						type: "integer",
					},
				},
				pid: {
					type: "integer",
				},
				pos: {
					type: "string",
				},
				ptModifier: {
					type: "number",
				},
				ratings: {
					type: "array",
					...genRatings(),
				},
				relatives: {
					type: "array",
					items: {
						type: "object",
						properties: {
							type: {
								enum: ["brother", "father", "son"],
							},
							pid: {
								type: "integer",
							},
							name: {
								type: "string",
							},
						},
						required: ["type", "pid", "name"],
					},
				},
				retiredYear: {
					anyOf: [
						{
							type: "integer",
						},
						{
							type: "null",
						},
					],
				},
				rosterOrder: {
					type: "integer",
				},
				srID: {
					type: "string",
				},
				stats: {
					type: "array",
					items: {
						type: "object",
						properties: {
							playoffs: {
								type: "boolean",
							},
							season: {
								type: "integer",
							},
							tid: {
								type: "integer",
							},
						},
						required: ["playoffs", "season", "tid"],
					},
				},
				statsTids: {
					type: "array",
					items: {
						type: "number",
					},
				},
				tid: {
					type: "integer",
				},
				transactions: {
					type: "array",
					items: {
						type: "object",
						properties: {
							season: {
								type: "integer",
							},
							phase: {
								type: "integer",
							},
							tid: {
								type: "integer",
							},
							type: {
								enum: [
									"draft",
									"freeAgent",
									"trade",
									"godMode",
									"import",
									"sisyphus",
								],
							},
							pickNum: {
								type: "integer",
							},
							fromTid: {
								type: "integer",
							},
							eid: {
								type: "integer",
							},
						},
						required: ["season", "phase", "tid", "type"],
					},
				},
				value: {
					type: "number",
				},
				valueNoPot: {
					type: "number",
				},
				watch: {
					type: "number",
				},
				weight: {
					anyOf: [
						{
							type: "number",
						},
						{
							type: "null",
						},
					],
				},
				yearsFreeAgent: {
					type: "integer",
				},
			},
			required: ["ratings", "tid"],
		},
	},
};
