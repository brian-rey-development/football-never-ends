import { awardsSchema } from "../../src/common/types/awards.ts";
import { definitions } from "./jsonSchema/definitions.ts";
import { draftAndFrontOffice } from "./jsonSchema/draftAndFrontOffice.ts";
import { gameAttributes } from "./jsonSchema/gameAttributes.ts";
import { gameLog } from "./jsonSchema/gameLog.ts";
import { zodJsonSchema } from "./jsonSchema/helpers.ts";
import { players } from "./jsonSchema/players.ts";
import { season } from "./jsonSchema/season.ts";
import { teams } from "./jsonSchema/teams.ts";
import { trades } from "./jsonSchema/trades.ts";

const testSchema = {
	$schema: "http://json-schema.org/draft-07/schema#",
	$id: "urn:fne:league-schema",
	title: "Test League File Schema",
	description: "Test only!",
	definitions: {},
	type: "object",
	required: ["version"],
	properties: {},
};

const gameSchema = () => ({
	$schema: "http://json-schema.org/draft-07/schema#",
	$id: "urn:fne:league-schema",
	title: "Football Never Ends League File Schema",
	description: "For use with Football Never Ends",

	definitions,

	type: "object",

	required: ["version"],

	properties: {
		version: {
			type: "integer",
		},
		startingSeason: {
			type: "integer",
		},
		awards: {
			type: "array",
			items: zodJsonSchema(awardsSchema),
		},
		...draftAndFrontOffice,
		gameAttributes,
		...gameLog,
		...players,
		...season,
		...teams,
		...trades,
	},
});

export const generateJsonSchema = (kind: "game" | "test" = "game") =>
	kind === "test" ? testSchema : gameSchema();
