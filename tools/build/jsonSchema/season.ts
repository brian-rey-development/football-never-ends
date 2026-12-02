export const season = {
	playoffSeries: {
		type: "array",
		items: {
			type: "object",
			properties: {
				season: {
					type: "integer",
				},
				currentRound: {
					type: "integer",
					minimum: -1,
				},
				series: {
					type: "array",
					items: {
						type: "array",
						items: {
							type: "object",
							properties: {
								home: {
									$ref: "#/definitions/playoffSeriesTeam",
								},
								away: {
									$ref: "#/definitions/playoffSeriesTeam",
								},
								gids: {
									type: "array",
									items: {
										type: "integer",
									},
								},
							},
							required: ["home"],
						},
					},
				},
			},
			required: ["season", "currentRound", "series"],
		},
	},
	schedule: {
		type: "array",
		items: {
			type: "object",
			properties: {
				awayTid: {
					type: "integer",
				},
				homeTid: {
					type: "integer",
				},
			},
			required: ["awayTid", "homeTid"],
		},
	},
	scheduledEvents: {
		type: "array",
		items: {
			type: "object",
			properties: {
				id: {
					type: "integer",
				},
				type: {
					type: "string",
				},
				season: {
					type: "integer",
				},
				phase: {
					type: "integer",
				},
				info: {
					type: "object",
				},
			},
			required: ["type", "season", "phase", "info"],
		},
	},
	seasonLeaders: {
		type: "array",
		items: {
			type: "object",
			properties: {
				season: {
					type: "integer",
				},
				age: {
					type: "integer",
				},
				regularSeason: {
					type: "object",
				},
				playoffs: {
					type: "object",
				},
				ratings: {
					type: "object",
				},
			},
			required: ["season", "age", "regularSeason", "playoffs", "ratings"],
		},
	},
};
