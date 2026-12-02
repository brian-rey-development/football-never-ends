export const genRatings = () => {
	const properties: Record<string, unknown> = {
		injuryIndex: {
			type: "integer",
		},
		ovr: {
			type: "number",
			minimum: 0,
			maximum: 100,
		},
		pos: {
			type: "string",
		},
		pot: {
			type: "number",
			minimum: 0,
			maximum: 100,
		},
		season: {
			type: "integer",
		},
		skills: {
			type: "array",
			items: {
				$ref: "#/definitions/playerSkill",
			},
		},
	};

	const ratings = [
		"hgt",
		"stre",
		"spd",
		"endu",
		"thv",
		"thp",
		"tha",
		"bsc",
		"elu",
		"rtr",
		"hnd",
		"rbk",
		"pbk",
		"pcv",
		"tck",
		"prs",
		"rns",
		"kpw",
		"kac",
		"ppw",
		"pac",
	];

	for (const rating of ratings) {
		properties[rating] = {
			type: "number",
			minimum: 0,
			maximum: 100,
		};
	}

	return {
		items: {
			type: "object",
			properties,
			required: ratings,
		},
	};
};
