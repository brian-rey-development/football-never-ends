import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

const OVERTIME_TYPES = ["bothPossess", "exceptFg", "suddenDeath"];

const nonNegativeIfNumber = (value: unknown) => {
	if (typeof value === "number" && value < 0) {
		throw new Error(copy.settings.errors.negative);
	}
};

export const gameSimulationSettings = section("Game Simulation", [
	{
		key: "numPeriods",
		godModeRequired: "always",
		type: "int",
		validator: (value) => {
			if (value <= 0) {
				throw new Error(copy.settings.errors.notPositive);
			}
		},
	},
	{
		key: "quarterLength",
		godModeRequired: "always",
		type: "float",
		validator: (value) => {
			if (value < 0) {
				throw new Error(copy.settings.errors.atLeastZero);
			}
		},
	},
	{
		key: "overtimeLength",
		type: "float",
		validator: (value) => {
			if (value <= 0) {
				throw new Error(copy.settings.errors.notPositive);
			}
		},
	},
	{
		key: "overtimeLengthPlayoffs",
		type: "floatOrNull",
		validator: (value) => {
			if (value !== null && value <= 0) {
				throw new Error(copy.settings.errors.blankOrPositive);
			}
		},
	},
	{
		key: "neutralSite",
		godModeRequired: "always",
		type: "string",
		options: ["never", "playoffs", "finals"],
	},
	{
		key: "maxOvertimes",
		type: "intOrNull",
		validator: nonNegativeIfNumber,
	},
	{
		key: "maxOvertimesPlayoffs",
		type: "intOrNull",
		validator: nonNegativeIfNumber,
	},
	{
		key: "footballOvertime",
		type: "string",
		options: OVERTIME_TYPES,
	},
	{
		key: "footballOvertimePlayoffs",
		type: "string",
		options: OVERTIME_TYPES,
	},
	{
		key: "shootoutRounds",
		type: "int",
		validator: nonNegativeIfNumber,
	},
	{
		key: "shootoutRoundsPlayoffs",
		type: "int",
		validateWith: ["maxOvertimesPlayoffs"],
		validator: (value, output) => {
			nonNegativeIfNumber(value);
			if (output.maxOvertimesPlayoffs !== null && value < 1) {
				throw new Error(copy.settings.errors.playoffShootoutRounds);
			}
		},
	},
	{
		key: "otl",
		type: "bool",
	},
	{
		key: "homeCourtAdvantage",
		godModeRequired: "always",
		type: "float",
		decoration: "percent",
	},
	{
		key: "scrimmageTouchbackKickoff",
		godModeRequired: "always",
		type: "int",
		validator: (value) => {
			if (value < 1 || value > 99) {
				throw new Error(copy.settings.errors.yardLine);
			}
		},
	},
	{
		key: "twoPointConversions",
		type: "bool",
	},
]);
