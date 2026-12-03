import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const teamMovementSettings = section("Team Movement", [
	{
		key: "autoExpandProb",
		type: "float",
		validator: (value) => {
			if (value < 0 || value > 1) {
				throw new Error(copy.settings.errors.notProbability);
			}
		},
	},
	{
		key: "autoExpandGeo",
		type: "string",
		options: ["naFirst", "naOnly", "any"],
	},
	{
		key: "autoExpandNumTeams",
		type: "int",
		validator: (value) => {
			if (value < 1) {
				throw new Error(copy.settings.errors.notPositive);
			}
		},
	},
	{
		key: "autoExpandMaxNumTeams",
		type: "int",
		validator: (value) => {
			if (value < 1) {
				throw new Error(copy.settings.errors.notPositive);
			}
		},
	},
	{
		key: "autoRelocateProb",
		type: "float",
		validator: (value) => {
			if (value < 0 || value > 1) {
				throw new Error(copy.settings.errors.notProbability);
			}
		},
	},
	{
		key: "autoRelocateGeo",
		type: "string",
		options: ["naFirst", "naOnly", "any"],
	},
	{
		key: "autoRelocateRebrand",
		type: "bool",
	},
	{
		key: "autoRelocateRealign",
		type: "bool",
	},
]);
