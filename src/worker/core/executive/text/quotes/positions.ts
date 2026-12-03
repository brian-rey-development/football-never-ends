import type { GameAttributesLeague } from "../../../../../common/types/gameAttributes.ts";
import type { QuoteFactKey } from "./frames/schema.ts";

export type LeagueGender = GameAttributesLeague["gender"];

export type PositionSpeech = {
	name: Readonly<Record<LeagueGender, string>>;
	room: string;
};

const same = (name: string) => ({ male: name, female: name });

export const POSITION_SPEECH: Readonly<Record<string, PositionSpeech>> = {
	QB: { name: same("quarterback"), room: "quarterbacks" },
	RB: { name: same("running back"), room: "running backs" },
	WR: { name: same("receiver"), room: "receivers" },
	TE: { name: same("tight end"), room: "tight ends" },
	OL: {
		name: { male: "offensive lineman", female: "offensive line player" },
		room: "offensive line",
	},
	DL: {
		name: { male: "defensive lineman", female: "defensive line player" },
		room: "defensive line",
	},
	LB: { name: same("linebacker"), room: "linebackers" },
	CB: { name: same("corner"), room: "corners" },
	S: { name: same("safety"), room: "safeties" },
	K: { name: same("kicker"), room: "kickers" },
	P: { name: same("punter"), room: "punters" },
	KR: { name: same("kick returner"), room: "returners" },
	PR: { name: same("punt returner"), room: "returners" },
};

export const positionFacts = (
	pos: string,
	gender: LeagueGender,
): Partial<Record<QuoteFactKey, string>> => {
	const speech = POSITION_SPEECH[pos];
	return speech === undefined
		? {}
		: { positionName: speech.name[gender], positionRoom: speech.room };
};
