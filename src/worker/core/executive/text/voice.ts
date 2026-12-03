import { boxMullerWith, clamp01 } from "@fne/kernel";
import type {
	ExecutiveBackground,
	ExecutiveVoice,
} from "../../../../common/executiveTypes.ts";
import {
	BACKGROUND_FAMILY,
	type BackgroundFamily,
} from "../../../../common/executiveBackgrounds.ts";
import { sampleCumSum } from "../kernel/rng.ts";

export type TicPlace = "opener" | "leadIn" | "mid" | "trailing" | "conclusion";

type TicLean = "plain" | "formal" | "blunt";

export type Tic = {
	id: string;
	text: string;
	places: readonly TicPlace[];
	candor?: true;
	lean?: TicLean;
};

const START: readonly TicPlace[] = ["opener", "leadIn"];
const START_MID: readonly TicPlace[] = ["opener", "leadIn", "mid"];
const START_MID_TRAILING: readonly TicPlace[] = [
	"opener",
	"leadIn",
	"mid",
	"trailing",
];
const LEAD_IN_MID_TRAILING: readonly TicPlace[] = ["leadIn", "mid", "trailing"];
const CLOSING: readonly TicPlace[] = ["conclusion"];

// Signature fillers, after the research guide: a speaker is one or two habits
// used in most answers. Frames already open with "Yeah," "Look," "Well," and
// "Honestly," so those stay frame vocabulary. Tics stay at two words or
// fewer, because a GM repeats them in most answers and a tic plus the words
// around it would otherwise become the most common 4-gram in the league. An
// opener starts the answer, a lead-in starts any statement, a mid tic follows
// the joint after the first comma ("and, you know, we"), a trailing tic ends
// a sentence as a qualifier ("we liked him, trust me."), and a conclusion
// marker starts the last sentence. Placement is drawn from the places a tic
// has, so a tic that fits several does not open every quote. Candor tics only
// fit a line the GM means.
export const TICS: readonly Tic[] = [
	{
		id: "youKnow",
		text: "You know",
		places: START_MID_TRAILING,
		lean: "plain",
	},
	{ id: "iMean", text: "I mean", places: START_MID, lean: "plain" },
	{
		id: "trustMe",
		text: "Trust me",
		places: START_MID_TRAILING,
		lean: "blunt",
	},
	{ id: "listen", text: "Listen", places: ["opener"], lean: "blunt" },
	{ id: "see", text: "See", places: ["opener"], lean: "plain" },
	{ id: "now", text: "Now", places: ["opener"], lean: "formal" },
	{ id: "thingIs", text: "Thing is", places: START, lean: "plain" },
	{ id: "obviously", text: "Obviously", places: LEAD_IN_MID_TRAILING },
	{
		id: "clearly",
		text: "Clearly",
		places: LEAD_IN_MID_TRAILING,
		lean: "formal",
	},
	{
		id: "ofCourse",
		text: "Of course",
		places: LEAD_IN_MID_TRAILING,
		lean: "formal",
	},
	{
		id: "basically",
		text: "Basically",
		places: LEAD_IN_MID_TRAILING,
		lean: "plain",
	},
	{ id: "personally", text: "Personally", places: LEAD_IN_MID_TRAILING },
	{
		id: "realistically",
		text: "Realistically",
		places: LEAD_IN_MID_TRAILING,
		lean: "formal",
	},
	{
		id: "mindYou",
		text: "Mind you",
		places: LEAD_IN_MID_TRAILING,
		lean: "plain",
	},
	{
		id: "inFairness",
		text: "In fairness",
		places: START_MID_TRAILING,
		lean: "formal",
	},
	{ id: "granted", text: "Granted", places: ["leadIn"], lean: "formal" },
	{
		id: "frankly",
		text: "Frankly",
		places: LEAD_IN_MID_TRAILING,
		candor: true,
		lean: "blunt",
	},
	{
		id: "candidly",
		text: "Candidly",
		places: LEAD_IN_MID_TRAILING,
		candor: true,
		lean: "formal",
	},
	{
		id: "truthfully",
		text: "Truthfully",
		places: LEAD_IN_MID_TRAILING,
		candor: true,
	},
	{
		id: "straightUp",
		text: "Straight up",
		places: START,
		candor: true,
		lean: "blunt",
	},
	{
		id: "truthIs",
		text: "Truth is",
		places: CLOSING,
		candor: true,
		lean: "plain",
	},
	{ id: "bottomLine", text: "Bottom line", places: CLOSING, lean: "blunt" },
	{ id: "pointIs", text: "Point is", places: CLOSING, lean: "plain" },
	{ id: "shortVersion", text: "Short version", places: CLOSING, lean: "plain" },
	{ id: "overall", text: "Overall", places: CLOSING, lean: "formal" },
	{ id: "netNet", text: "Net-net", places: CLOSING, lean: "formal" },
];

export const MAX_TIC_OWNERS = 3;

type VoiceLean = { formality: number; bluntness: number };

const LEANS: Record<BackgroundFamily, VoiceLean> = {
	collegeScouting: { formality: 0.45, bluntness: 0.5 },
	capologist: { formality: 0.8, bluntness: 0.35 },
	formerPlayer: { formality: 0.2, bluntness: 0.8 },
	analytics: { formality: 0.75, bluntness: 0.45 },
	assistantGm: { formality: 0.55, bluntness: 0.4 },
};

const TRAIT_SIGMA = 0.12;

const SENTENCE_PARTS: [ExecutiveVoice["sentenceParts"], number][] = [
	[1, 0.3],
	[2, 0.8],
	[3, 1],
];

const TWO_TIC_CHANCE = 0.5;
export const MIN_TIC_RATE = 0.5;
export const MAX_TIC_RATE = 0.7;
const LEAN_SCALE = 2;

const leanFactor = (lean: TicLean | undefined, voice: VoiceLean) => {
	if (lean === undefined) {
		return 1;
	}
	const fit = {
		plain: 1 - voice.formality,
		formal: voice.formality,
		blunt: voice.bluntness,
	}[lean];
	return LEAN_SCALE * fit;
};

const cumulativeTics = (pool: readonly Tic[], voice: VoiceLean) => {
	let total = 0;
	return pool.map((tic): [Tic, number] => {
		total += leanFactor(tic.lean, voice);
		return [tic, total];
	});
};

const isClosingOnly = (tic: Tic) =>
	tic.places.every((place) => place === "conclusion");

// A GM's first tic must be able to land on most answers, so it is neither a
// closing marker, which needs two sentences, nor a candor word, which skips
// every guarded line.
const fitsAnyLine = (tic: Tic) => !isClosingOnly(tic) && tic.candor !== true;

// A tic already used by MAX_TIC_OWNERS GMs is off the table, so no two GMs
// in a league sound alike, unless the league outgrows the pool.
const ticPool = (
	owners: ReadonlyMap<string, number>,
	picked: readonly Tic[],
	first: boolean,
) => {
	const open = TICS.filter(
		(tic) => !picked.includes(tic) && !(first && !fitsAnyLine(tic)),
	);
	const free = open.filter((tic) => (owners.get(tic.id) ?? 0) < MAX_TIC_OWNERS);
	return free.length > 0 ? free : open;
};

const drawTics = (
	rng: () => number,
	voice: VoiceLean,
	owners: ReadonlyMap<string, number>,
) => {
	const count = rng() < TWO_TIC_CHANCE ? 2 : 1;
	const picked: Tic[] = [];
	for (let i = 0; i < count; i++) {
		const pool = ticPool(owners, picked, i === 0);
		picked.push(sampleCumSum(rng, cumulativeTics(pool, voice)));
	}
	return picked.map((tic) => tic.id);
};

export const drawVoice = (
	background: ExecutiveBackground,
	rng: () => number,
	ticOwners: ReadonlyMap<string, number> = new Map(),
): ExecutiveVoice => {
	const lean = LEANS[BACKGROUND_FAMILY[background]];
	const sentenceParts = sampleCumSum(rng, SENTENCE_PARTS);
	const formality = clamp01(boxMullerWith(rng, lean.formality, TRAIT_SIGMA));
	const bluntness = clamp01(boxMullerWith(rng, lean.bluntness, TRAIT_SIGMA));
	const tics = drawTics(rng, { formality, bluntness }, ticOwners);
	const ticRate = MIN_TIC_RATE + rng() * (MAX_TIC_RATE - MIN_TIC_RATE);
	return { sentenceParts, formality, bluntness, tics, ticRate };
};
