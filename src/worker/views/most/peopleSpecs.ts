import helpers from "../../util/helpers.ts";
import { playerValue } from "./shared.ts";
import type { SpecBuilder } from "./types.ts";

export const noRing: SpecBuilder = () => ({
	title: "Best Players Without a Ring",
	description:
		"These are the best players who never won a league championship.",
	extraCols: [],
	filter: (p) => p.awards.every((award) => award.type !== "Won Championship"),
	getValue: playerValue,
});

export const noMvp: SpecBuilder = () => ({
	title: "Best Players Without an MVP",
	description: "These are the best players who never won an MVP award.",
	extraCols: [],
	filter: (p) =>
		p.awards.every(
			(award) =>
				award.type !== undefined ||
				award.numTeams !== undefined ||
				award.actAs !== "mvp",
		),
	getValue: playerValue,
});

export const hallOfGood: SpecBuilder = () => ({
	title: "Hall of Good",
	description:
		"These are the best retired players who did not make the Hall of Fame.",
	extraCols: [],
	filter: (p) => p.retiredYear < Infinity && !p.hof,
	getValue: playerValue,
});

export const jerseyNumber: SpecBuilder = (arg) => {
	if (arg === undefined) {
		throw new Error("Jersey number must be specified in the URL");
	}

	return {
		title: `Best Players With Jersey Number ${arg}`,
		description: `These are the best players who spent the majority of their career wearing #${arg}. <a href="${helpers.leagueUrl(
			["frivolities", "jersey_numbers"],
		)}">Other jersey numbers.</a>`,
		extraCols: [],
		filter: (p) => helpers.getJerseyNumber(p, "mostCommon") === arg,
		getValue: playerValue,
	};
};

export const country: SpecBuilder = (arg) => {
	if (arg === undefined) {
		throw new Error("Country must be specified in the URL");
	}

	return {
		title: `Best Players From ${arg}`,
		description: `These are the best players from the country ${arg}. <a href="${helpers.leagueUrl(
			["frivolities", "countries"],
		)}">Other countries.</a>`,
		extraCols: [],
		filter: (p) => helpers.getCountry(p.born.loc) === arg,
		getValue: playerValue,
	};
};

export const college: SpecBuilder = (arg) => {
	if (arg === undefined) {
		throw new Error("College must be specified in the URL");
	}

	return {
		title: `Best Players From ${arg}`,
		description: `These are the best players from the college ${arg}. <a href="${helpers.leagueUrl(
			["frivolities", "colleges"],
		)}">Other colleges.</a>`,
		extraCols: [],
		filter: (p) => {
			const college = p.college && p.college !== "" ? p.college : "None";
			return college === arg;
		},
		getValue: playerValue,
	};
};
