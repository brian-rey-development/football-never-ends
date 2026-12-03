import { choiceWith, uniformWith, type Rng } from "@fne/kernel";
import type {
	PlayerBioInfoProcessed,
	Race,
} from "../../../common/types/player.ts";
import local from "../../util/local.ts";
import { loadNames } from "../../util/loadNames.ts";

const getFromCumSumArray = <T extends string>(
	array: [T, number][],
	rng: Rng,
) => {
	const rand = uniformWith(rng, 0, array.at(-1)![1]);
	const foundRow = array.find((row) => row[1] >= rand);

	if (foundRow === undefined) {
		throw new Error(`Undefined foundRow (rand=${rand}`);
	}

	return foundRow[0];
};

// https://slapshot.blogs.nytimes.com/2011/02/20/hockeys-heartland-state-by-state/ for hockey, 2020 census populations for other sports
export const usaStateFrequencies: Record<string, number> = {
	Alabama: 4779736,
	Alaska: 710231,
	Arizona: 6392017,
	Arkansas: 2915918,
	California: 37254523,
	Colorado: 5029196,
	Connecticut: 3574097,
	Delaware: 897934,
	"District of Columbia": 601723,
	Florida: 18801310,
	Georgia: 9687653,
	Hawaii: 1360301,
	Idaho: 1567582,
	Illinois: 12830632,
	Indiana: 6483802,
	Iowa: 3046355,
	Kansas: 2853118,
	Kentucky: 4339367,
	Louisiana: 4533372,
	Maine: 1328361,
	Maryland: 5773552,
	Massachusetts: 6547629,
	Michigan: 9883640,
	Minnesota: 5303925,
	Mississippi: 2967297,
	Missouri: 5988927,
	Montana: 989415,
	Nebraska: 1826341,
	Nevada: 2700551,
	"New Hampshire": 1316470,
	"New Jersey": 8791894,
	"New Mexico": 2059179,
	"New York": 19378102,
	"North Carolina": 9535483,
	"North Dakota": 672591,
	Ohio: 11536504,
	Oklahoma: 3751351,
	Oregon: 3831074,
	Pennsylvania: 12702379,
	"Rhode Island": 1052567,
	"South Carolina": 4625364,
	"South Dakota": 814180,
	Tennessee: 6346105,
	Texas: 25145561,
	Utah: 2763885,
	Vermont: 625741,
	Virginia: 8001024,
	Washington: 6724540,
	"West Virginia": 1852994,
	Wisconsin: 5686986,
	Wyoming: 563626,
};

// 2016 census populations
const canadaProvinceFrequencies = {
	Alberta: 4067175,
	"British Columbia": 4648055,
	Manitoba: 1278365,
	"New Brunswick": 747101,
	"Newfoundland and Labrador": 519716,
	"Northwest Territories": 41786,
	"Nova Scotia": 923598,
	Nunavut: 35944,
	Ontario: 13448494,
	"Prince Edward Island": 142907,
	Quebec: 8164361,
	Saskatchewan: 1098352,
	Yukon: 35874,
};

const STATE_FREQUENCIES = new Map<string, Record<string, number>>([
	["USA", usaStateFrequencies],
	["Canada", canadaProvinceFrequencies],
]);

export const withState = (country: string, rng: Rng = Math.random) => {
	const frequencies = STATE_FREQUENCIES.get(country);
	const state =
		frequencies &&
		choiceWith(rng, Object.keys(frequencies), Object.values(frequencies));
	return state ? `${state}, ${country}` : country;
};

type GeneratedName = {
	college: string;
	country: string;
	firstName: string;
	lastName: string;
	race: Race;
};

const name = async (countryOverride?: string): Promise<GeneratedName> => {
	// This makes it wait until g is loaded before calling loadNames, so user-defined playerBioInfo will be used if provided
	let playerBioInfo;
	if (local.playerBioInfo !== undefined) {
		playerBioInfo = local.playerBioInfo;
	} else {
		playerBioInfo = await loadNames();
		local.playerBioInfo = playerBioInfo;
	}

	return nameFromBioInfo(playerBioInfo, countryOverride);
};

const requireFrequencies = (playerBioInfo: PlayerBioInfoProcessed) => {
	const { frequencies } = playerBioInfo;
	if (!frequencies || frequencies.length === 0) {
		throw new Error("No countries in playerBioInfo");
	}
	return frequencies;
};

const resolveCountry = (
	playerBioInfo: PlayerBioInfoProcessed,
	countryOverride: string | undefined,
	rng: Rng,
) => {
	const frequencies = requireFrequencies(playerBioInfo);
	const { countries } = playerBioInfo;
	const picked =
		countryOverride && countries[countryOverride]
			? countryOverride
			: getFromCumSumArray(frequencies, rng);
	const country =
		picked === "Equador" && !countries[picked] ? "Ecuador" : picked;

	if (!countries[country]) {
		throw new Error(`Country "${country}" missing in playerBioInfo countries`);
	}
	return country;
};

const pickCollege = (
	playerBioInfo: PlayerBioInfoProcessed,
	infoCountry: PlayerBioInfoProcessed["countries"][string],
	rng: Rng,
) => {
	let college = "";
	const colleges = infoCountry.colleges ?? playerBioInfo.default.colleges;
	if (colleges && colleges.length > 0) {
		const fractionSkipCollege =
			infoCountry.fractionSkipCollege ??
			playerBioInfo.default.fractionSkipCollege;

		if (rng() > fractionSkipCollege) {
			college = getFromCumSumArray(colleges, rng);
		}
	}

	return college;
};

const pickName = (
	names: [string, number][] | undefined,
	kind: "first" | "last",
	country: string,
	rng: Rng,
) => {
	if (!names || names.length === 0) {
		throw new Error(`No ${kind} names found for ${country}`);
	}
	return getFromCumSumArray(names, rng);
};

// The synchronous part of name, for callers that already hold the bio info and must not yield in the middle of a seeded stream
export const nameFromBioInfo = (
	playerBioInfo: PlayerBioInfoProcessed,
	countryOverride?: string,
	rng: Rng = Math.random,
): GeneratedName => {
	const country = resolveCountry(playerBioInfo, countryOverride, rng);
	const infoCountry = playerBioInfo.countries[country]!;
	const firstName = pickName(infoCountry.first, "first", country, rng);
	const lastName = pickName(infoCountry.last, "last", country, rng);
	const college = pickCollege(playerBioInfo, infoCountry, rng);
	const races = infoCountry.races ?? playerBioInfo.default.races;
	const race = getFromCumSumArray(races, rng);
	return {
		college,
		country: withState(country, rng),
		firstName,
		lastName,
		race,
	};
};

export default name;
