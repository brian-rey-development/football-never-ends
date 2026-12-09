import { tenureMark } from "./helpers.ts";

export const draftAndFrontOffice = {
	draftPicks: {
		type: "array",
		items: {
			type: "object",
			properties: {
				dpid: {
					type: "integer",
				},
				tid: {
					type: "integer",
				},
				originalTid: {
					type: "integer",
				},
				round: {
					type: "integer",
					minimum: 1,
				},
				pick: {
					type: "integer",
					minimum: 0,
				},
				season: {
					anyOf: [
						{
							type: "integer",
						},
						{
							type: "string",
						},
					],
				},
			},
			required: ["tid", "originalTid", "round", "season"],
		},
	},
	draftLotteryResults: {
		type: "array",
		items: {
			type: "object",
			properties: {
				season: {
					type: "integer",
				},
				result: {
					type: "array",
					items: {
						type: "object",
						properties: {
							tid: {
								type: "integer",
							},
							originalTid: {
								type: "integer",
							},
							chances: {
								type: "integer",
								minimum: 0,
							},
							pick: {
								type: "integer",
								minimum: 1,
							},
							dpid: {
								type: "integer",
							},
						},
						required: ["tid", "originalTid", "chances", "dpid"],
					},
				},
			},
			required: ["season", "result"],
		},
	},
	events: {
		type: "array",
		items: {
			type: "object",
			properties: {},
		},
	},
	executives: {
		type: "array",
		items: {
			type: "object",
			properties: {
				eid: {
					type: "integer",
				},
				role: {
					type: "string",
					enum: ["gm", "owner", "coach", "oc", "dc"],
				},
				traits: {
					type: "object",
				},
				voice: {
					type: "object",
				},
				tenures: {
					type: "array",
					items: {
						type: "object",
						properties: {
							tid: {
								type: "integer",
							},
							start: tenureMark,
							end: tenureMark,
						},
						required: ["tid", "start"],
					},
				},
				memories: {
					type: "array",
				},
				quotes: {
					type: "array",
				},
			},
			required: ["role", "tenures"],
		},
	},
	tasks: {
		type: "array",
		items: {
			type: "object",
			properties: {
				id: {
					type: "integer",
				},
				tid: {
					type: "integer",
				},
				text: {
					type: "string",
				},
				pid: {
					type: "integer",
				},
				done: {
					type: "boolean",
				},
				created: {
					type: "object",
				},
				completed: {
					type: "object",
				},
			},
			required: ["tid", "text", "done", "created"],
		},
	},
};
