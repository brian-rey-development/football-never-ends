export const definitions = {
	playerContract: {
		type: "object",
		properties: {
			amount: {
				type: "number",
				minimum: 0,
			},
			exp: {
				type: "number",
			},
			rookie: {
				const: true,
			},
		},
		required: ["amount", "exp"],
	},
	contract: {
		type: "object",
		properties: {
			// Defaults to "unknown"
			type: {
				enum: ["rookie", "reSign", "freeAgent", "unknown"],
			},
			eid: {
				type: "integer",
			},
			start: {
				type: "integer",
			},
			amounts: {
				type: "array",
				items: {
					// Not minimum 0, because some people use a negative amount for released players for various purposes
					type: "number",
				},
				minItems: 1,
			},
			// Defaults to [], meaning nothing is known to have been paid
			payments: {
				type: "array",
				items: {
					type: "object",
					properties: {
						season: {
							type: "integer",
						},
						tid: {
							type: "integer",
						},
						amount: {
							type: "number",
						},
					},
					required: ["season", "tid", "amount"],
				},
			},
			// Last season whose salary is owed if the player is released. Left out means fully guaranteed.
			guaranteedThrough: {
				type: "integer",
			},
			endedEarly: {
				type: "object",
				properties: {
					season: {
						type: "integer",
					},
					phase: {
						type: "integer",
					},
					// Team that released the player, which still owes the rest of the contract
					tid: {
						type: "integer",
					},
				},
				required: ["season", "phase"],
			},
		},
		required: ["start", "amounts"],
	},
	playerInjury: {
		type: "object",
		properties: {
			gamesRemaining: {
				type: "integer",
				minimum: 0,
			},
			type: {
				type: "string",
			},
		},
		required: ["gamesRemaining", "type"],
	},
	playoffSeriesTeam: {
		type: "object",
		properties: {
			cid: {
				type: "integer",
			},
			seed: {
				type: "integer",
				minimum: 1,
			},
			tid: {
				type: "integer",
			},
			won: {
				type: "integer",
				minimum: 0,
			},
		},
		required: ["cid", "seed", "tid", "won"],
	},
	playerSkill: {
		type: "string",
		enum: ["Pa", "Pd", "Ps", "A", "X", "H", "Bp", "Br", "PR", "RS", "L"],
	},
	tradeTeam: {
		type: "object",
		properties: {
			dpids: {
				type: "array",
				items: {
					type: "integer",
				},
			},
			pids: {
				type: "array",
				items: {
					type: "integer",
				},
			},
			tid: {
				type: "integer",
			},
		},
		required: ["dpids", "pids", "tid"],
	},
	div: {
		type: "object",
		properties: {
			abbrev: {
				type: "string",
			},
			did: {
				type: "integer",
			},
			cid: {
				type: "integer",
			},
			name: {
				type: "string",
			},
		},
		required: ["did", "cid", "name"],
	},
	conf: {
		type: "object",
		properties: {
			abbrev: {
				type: "string",
			},
			cid: {
				type: "integer",
			},
			name: {
				type: "string",
			},
		},
		required: ["cid", "name"],
	},
};
