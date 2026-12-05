import { lerp, mulberry32, pick } from "./random.ts";
import type { FaceMood, MoodName, PersonRole, Weighted } from "./types.ts";

type Mood = { smile: number; open: number; lopsided?: boolean };

// A face reads as alive when mouth, cheeks, lower lids and brows move together, so one mood sets all four. It has its own random stream, so adding it changed no one's features.
const MOODS: Record<MoodName, Mood> = {
	grin: { smile: 1, open: 1 },
	smile: { smile: 0.8, open: 0 },
	smirk: { smile: 0.6, open: 0, lopsided: true },
	calm: { smile: 0.3, open: 0 },
};

const MOOD_MIX: Record<PersonRole, Weighted<MoodName>> = {
	player: [
		["grin", 3],
		["smile", 4],
		["smirk", 2],
		["calm", 1.5],
	],
	gm: [
		["grin", 2],
		["smile", 5],
		["smirk", 2],
		["calm", 1],
	],
	coach: [
		["grin", 1],
		["smile", 3],
		["smirk", 2],
		["calm", 3],
	],
	owner: [
		["grin", 1],
		["smile", 4],
		["smirk", 2],
		["calm", 2],
	],
};

export const moodOf = (seed: number, role: PersonRole): FaceMood => {
	const rng = mulberry32(seed * 6007 + 41);
	const mood = MOODS[pick(rng, MOOD_MIX[role])];
	return {
		smile: mood.smile * lerp(0.85, 1.1, rng()),
		open: mood.open * lerp(0.8, 1.1, rng()),
		smirk: mood.lopsided ? (rng() < 0.5 ? -1 : 1) : 0,
		browLift: lerp(0.5, 2.5, rng()),
	};
};
