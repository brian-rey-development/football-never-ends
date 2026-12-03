import { clamp, last } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type {
	Player,
	Relative,
	RelativeType,
} from "../../../common/types/player.ts";
import setJerseyNumber from "./setJerseyNumber.ts";
import {
	getUnavailableJerseyNumbers,
	isJerseyNumberAllowedForPos,
} from "./genJerseyNumber.ts";
import {
	fromRoman,
	isValidRomanNumeral,
	toRoman,
} from "../../util/romanNumerals.ts";
import { generateFace } from "../../util/face.ts";
import { randInt, choice } from "../../../common/random.ts";
import name from "./name.ts";

type ParsedLastName = [string, number | undefined];

const NAMED_SUFFIXES = new Map([
	["Sr.", 1],
	["Jr.", 2],
]);

const parseLastName = (lastName: string): ParsedLastName => {
	const parts = lastName.split(" ");
	const suffix = parts.at(-1)!;
	if (parts.length === 1) {
		return [lastName, undefined];
	}

	const suffixNumber =
		NAMED_SUFFIXES.get(suffix) ??
		(isValidRomanNumeral(suffix) ? fromRoman(suffix) : undefined);
	return suffixNumber === undefined
		? [lastName, undefined]
		: [parts.slice(0, -1).join(" "), suffixNumber];
};

const getSuffix = (suffixNumber: number): string => {
	if (suffixNumber <= 2) {
		return "Jr.";
	}

	return toRoman(suffixNumber);
};

const hasRelative = (p: Player, type: RelativeType) => {
	return p.relatives.some((relative) => relative.type === type);
};

const getRelatives = async (
	p: Player,
	type: RelativeType,
): Promise<Player[]> => {
	const pids = p.relatives
		.filter((rel) => rel.type === type)
		.map((rel) => rel.pid);
	const players = await idb.merged.players.getAll({ pids });

	return players.filter((p2) => !!p2);
};

const addRelative = (p: Player, relative: Relative) => {
	// Don't add duplicate
	if (
		p.relatives.some(
			({ type, pid }) => type === relative.type && pid === relative.pid,
		)
	) {
		return;
	}

	if (relative.type === "father") {
		p.relatives.unshift(relative);
	} else {
		p.relatives.push(relative);
	}
};

// Normally this code runs for a draft prospect, but in a new league it runs for random players already on teams! Great!
// The number must be allowed for the new relative's position
const makeSimilarJerseyNumber = async (
	existingRelative: Player,
	newRelative: Player,
) => {
	const { jerseyNumber } = existingRelative;
	const pos = last(newRelative.ratings).pos;
	if (!jerseyNumber || !isJerseyNumberAllowedForPos(jerseyNumber, pos)) {
		return;
	}

	// A number retired for the existing relative is allowed, just for fun
	const unavailable = await getUnavailableJerseyNumbers(
		newRelative.tid,
		[newRelative.pid],
		[existingRelative.pid],
	);
	if (!unavailable.has(jerseyNumber)) {
		setJerseyNumber(newRelative, jerseyNumber);
	}
};

// 50% chance of going to the same college and having the samer jersey number
const makeSimilar = async (existingRelative: Player, newRelative: Player) => {
	if (existingRelative.college !== "" && Math.random() < 0.5) {
		newRelative.college = existingRelative.college;
	}

	if (existingRelative.jerseyNumber && Math.random() < 0.5) {
		await makeSimilarJerseyNumber(existingRelative, newRelative);
	}

	if (!existingRelative.imgURL) {
		newRelative.face = generateFace({
			relative: existingRelative.face,
		});
	}
};

const applyNewCountry = async (p: Player, relative: Player) => {
	const relativeCountry = helpers.getCountry(relative.born.loc);
	const newCountry = helpers.getCountry(p.born.loc) !== relativeCountry;

	if (newCountry) {
		const { college, firstName, race } = await name(relativeCountry);

		p.college = college;
		p.firstName = firstName;

		// Generate new name and face
		p.face = generateFace({ race });
	}

	// Make them the same state/province, if USA/Canada
	p.born.loc = relative.born.loc;
};

const fullName = (p: Player) => `${p.firstName} ${p.lastName}`;

const toRelative = (p: Player, type: RelativeType): Relative => ({
	type,
	pid: p.pid,
	name: fullName(p),
});

const linkAsBrothers = (a: Player, b: Player) => {
	addRelative(a, toRelative(b, "brother"));
	addRelative(b, toRelative(a, "brother"));
};

const MIN_FATHER_YEARS_OLDER = 21;
const MAX_FATHER_YEARS_OLDER = 40;
const NUM_SEASONS_IN_NEW_LEAGUE_DEFAULT = 20;

const pickFatherDraftYear = (p: Player) => {
	const maxYearsAgo = clamp(
		p.draft.year -
			(g.get("startingSeason") - NUM_SEASONS_IN_NEW_LEAGUE_DEFAULT),
		MIN_FATHER_YEARS_OLDER,
		MAX_FATHER_YEARS_OLDER,
	);
	return p.draft.year - randInt(MIN_FATHER_YEARS_OLDER, maxYearsAgo);
};

// 10 for Sr, 15 for Jr, etc - make it more likely for older lineages to continue
const fatherWeight = ({ lastName }: Player) => {
	const [, suffixNumber] = parseLastName(lastName);
	return typeof suffixNumber === "number"
		? clamp(5 + 10 * suffixNumber, 0, 40)
		: 1;
};

// Find a player from a draft 21-40 years ago to make the father
const findFather = async (p: Player) => {
	const draftYear = pickFatherDraftYear(p);
	const possibleFathers = (
		await idb.merged.players.getAll({ draftYear })
	).filter(
		(father) =>
			typeof father.diedYear !== "number" || father.diedYear >= p.born.year,
	);

	// League must be too new, draft class doesn't exist
	return possibleFathers.length === 0
		? undefined
		: choice(possibleFathers, fatherWeight);
};

// Only rename to be a Jr if the father has no son yet (first is always Jr)
const nameSonAfterFather = (
	p: Player,
	father: Player,
	[fatherLastName, fatherSuffixNumber]: ParsedLastName,
) => {
	if (hasRelative(father, "son")) {
		p.lastName = fatherLastName;
		return;
	}

	const sonSuffixNumber =
		typeof fatherSuffixNumber === "number" ? fatherSuffixNumber + 1 : 2;
	p.firstName = father.firstName;
	p.lastName = `${fatherLastName} ${getSuffix(sonSuffixNumber)}`;

	if (fatherSuffixNumber === undefined) {
		father.lastName += ` Sr.`;
	}
};

// Handle case where father has other sons. Add new brother to each of the existing sons, and existing brothers to new son
const linkExistingSons = async (p: Player, father: Player) => {
	const existingSons = await getRelatives(father, "son");
	for (const existingSon of existingSons) {
		linkAsBrothers(existingSon, p);
	}
	await idb.cache.players.putAll(existingSons);
};

// Handle case where son already has other brothers
const giveBrothersTheFather = async (
	p: Player,
	father: Player,
	relFather: Relative,
) => {
	const brothers = await getRelatives(p, "brother");

	for (const brother of brothers) {
		if (!hasRelative(brother, "father")) {
			// Add father to each brother (assuming they don't somehow already have another father)
			brother.born.loc = father.born.loc;
			addRelative(brother, relFather);
			await idb.cache.players.put(brother);

			// Add existing brothers as sons to father
			addRelative(father, toRelative(brother, "son"));
		}
	}
};

const putPlayers = async (...players: Player[]) => {
	for (const p of players) {
		await idb.cache.players.put(p);
	}
};

// Sanity check - player must not already have father. applyNewCountry is called before giving the Jr. the father's first name, so father's name doesn't get overwritten
export const makeSon = async (p: Player) => {
	const father = hasRelative(p, "father") ? undefined : await findFather(p);
	if (!father) {
		return;
	}
	await applyNewCountry(p, father);
	nameSonAfterFather(p, father, parseLastName(father.lastName));
	if (hasRelative(father, "son")) {
		await linkExistingSons(p, father);
	}
	const relFather = toRelative(father, "father");
	if (hasRelative(p, "brother")) {
		await giveBrothersTheFather(p, father, relFather);
	}
	addRelative(p, relFather);
	addRelative(father, toRelative(p, "son"));
	await makeSimilar(father, p);
	await putPlayers(p, father);
};

// Find a player from a draft 0-5 years ago to make the brother
const findBrother = async (p: Player) => {
	const draftYear = p.draft.year - randInt(0, 5);
	const existingRelativePids = p.relatives.map((rel) => rel.pid);
	const possibleBrothers = (
		await idb.merged.players.getAll({ draftYear })
	).filter((p2) => p2.pid !== p.pid && !existingRelativePids.includes(p2.pid));

	// League must be too new, draft class doesn't exist
	return possibleBrothers.length === 0 ? undefined : choice(possibleBrothers);
};

// Handle case where one brother already has a brother
const shareBrothersWith = async (brother1: Player, brother2: Player) => {
	const brothers = await getRelatives(brother1, "brother");
	for (const otherBrother of brothers) {
		linkAsBrothers(otherBrother, brother2);
	}
	await idb.cache.players.putAll(brothers);
};

// Handle case where one brother already has a father
const shareFatherWith = async (brother1: Player, brother2: Player) => {
	const [father] = await getRelatives(brother1, "father");
	if (!father) {
		return;
	}

	addRelative(father, toRelative(brother2, "son"));
	await idb.cache.players.put(father);
	addRelative(brother2, toRelative(father, "father"));
};

const linkBrotherEdgeCases = async (brother1: Player, brother2: Player) => {
	if (hasRelative(brother1, "brother")) {
		await shareBrothersWith(brother1, brother2);
	}

	if (hasRelative(brother1, "father")) {
		await shareFatherWith(brother1, brother2);
	}
};

// If p already has a brother, this would be hard to get right because the names of various players stored in Player.relatives would need to be updated. It's okay if the player picked to be p's brother has other brothers, though!
// If target player already has a father, can't change its last name as easily, but we might need to in applyNewCountry to make nationalities match
export const makeBrother = async (p: Player) => {
	if (hasRelative(p, "brother") || hasRelative(p, "father")) {
		return;
	}

	const brother = await findBrother(p);
	if (!brother) {
		return;
	}

	p.lastName = parseLastName(brother.lastName)[0]; // In case the brother is a Jr...
	await applyNewCountry(p, brother);

	await linkBrotherEdgeCases(p, brother);
	await linkBrotherEdgeCases(brother, p);
	linkAsBrothers(p, brother);
	await makeSimilar(brother, p);
	await putPlayers(p, brother);
};

const addRelatives = async (p: Player) => {
	if (p.real) {
		return;
	}

	if (Math.random() < g.get("sonRate")) {
		await makeSon(p);
	}

	if (Math.random() < g.get("brotherRate")) {
		await makeBrother(p);
	}
};

export default addRelatives;
