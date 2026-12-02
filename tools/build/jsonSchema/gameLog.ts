export const gameLog = {
	games: {
		type: "array",
		items: {
			type: "object",
			properties: {
				att: {
					type: "integer",
				},
				finals: {
					type: "boolean",
				},
				gid: {
					type: "integer",
				},
				lost: {
					type: "object",
					properties: {
						tid: {
							type: "integer",
						},
						pts: {
							type: "integer",
						},
					},
					required: ["tid", "pts"],
				},
				playoffs: {
					type: "boolean",
				},
				overtimes: {
					type: "integer",
					minimum: 0,
				},
				season: {
					type: "integer",
				},
				teams: {
					type: "array",
					items: {},
					minItems: 2,
					maxItems: 2,
				},
				won: {
					type: "object",
					properties: {
						tid: {
							type: "integer",
						},
						pts: {
							type: "integer",
						},
					},
					required: ["tid", "pts"],
				},
			},
			required: ["att", "lost", "overtimes", "season", "teams", "won"],
		},
	},
	messages: {
		type: "array",
		items: {
			type: "object",
			properties: {
				mid: {
					type: "integer",
				},
				from: {
					type: "string",
				},
				read: {
					type: "boolean",
				},
				text: {
					type: "string",
				},
				year: {
					type: "integer",
				},
				tid: {
					type: "integer",
				},
				subject: {
					type: "string",
				},
				ownerMoods: {
					type: "array",
					items: {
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
				},
			},
			required: ["from", "read", "text", "year"],
		},
	},
	negotiations: {
		type: "array",
		items: {
			type: "object",
			properties: {
				pid: {
					type: "integer",
				},
				tid: {
					type: "integer",
				},
				resigning: {
					type: "boolean",
				},
			},
			required: ["pid", "tid", "resigning"],
		},
	},
	playerFeats: {
		type: "array",
		items: {
			type: "object",
			properties: {
				fid: {
					type: "integer",
				},
				pid: {
					type: "integer",
				},
				name: {
					type: "string",
				},
				pos: {
					type: "string",
				},
				season: {
					type: "integer",
				},
				tid: {
					type: "integer",
				},
				oppTid: {
					type: "integer",
				},
				playoffs: {
					type: "boolean",
				},
				gid: {
					type: "integer",
				},
				stats: {},
				result: {
					enum: ["W", "L", "T"],
				},
				score: {
					type: "string",
				},
				overtimes: {
					type: "integer",
					minimum: 0,
				},
			},
			required: [
				"pid",
				"name",
				"pos",
				"season",
				"tid",
				"oppTid",
				"playoffs",
				"gid",
				"stats",
				"score",
				"overtimes",
			],
		},
	},
};
