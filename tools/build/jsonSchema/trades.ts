export const trades = {
	savedTrades: {
		type: "array",
		items: {
			type: "object",
			properties: {
				hash: {
					type: "string",
				},
				tid: {
					type: "integer",
				},
			},
			required: ["hash", "tid"],
		},
	},
	trade: {
		type: "array",
		items: {
			type: "object",
			properties: {
				rid: {
					type: "integer",
					minimum: 0,
					maximum: 0,
				},
				teams: {
					type: "array",
					items: [
						{
							$ref: "#/definitions/tradeTeam",
						},
						{
							$ref: "#/definitions/tradeTeam",
						},
					],
					minItems: 2,
					maxItems: 2,
				},
			},
			required: ["rid", "teams"],
		},
		maxItems: 1,
	},
};
