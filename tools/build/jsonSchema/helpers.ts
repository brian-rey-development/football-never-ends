import { toJSONSchema, type ZodType } from "zod";

export const zodJsonSchema = (schema: ZodType) => {
	const jsonSchema: Record<string, unknown> = toJSONSchema(schema, {
		target: "draft-07",

		// This is to handle z.undefined().optional() which ideally would just not appear in the schema at all as a property of an object, but I think that's not possible
		unrepresentable: "any",
	});

	delete jsonSchema.$schema;

	return jsonSchema;
};

export const wrap = (child: object) => ({
	anyOf: [
		{
			type: "array",
			minItems: 1,
			items: {
				type: "object",
				properties: {
					start: {
						anyOf: [
							{
								type: "null",
							},
							{
								type: "integer",
							},
						],
					},
					value: child,
				},
				required: ["start", "value"],
			},
		},
		child,
	],
});

export const tenureMark = {
	type: "object",
	properties: {
		season: {
			type: "integer",
		},
		phase: {
			type: "integer",
			minimum: -2,
			maximum: 8,
		},
		eventEid: {
			type: "integer",
		},
	},
	required: ["season", "phase"],
};
