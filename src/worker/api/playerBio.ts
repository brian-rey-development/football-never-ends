import { PLAYER } from "../../common/constants.ts";
import { RATINGS, DEFAULT_LEVEL } from "@fne/football";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import local from "../util/local.ts";
import { withState } from "../core/player/name.ts";
import { loadNames } from "../util/loadNames.ts";
import { assertDefined } from "../../common/utils.ts";
import { generateFace } from "../util/face.ts";
import { choice } from "../../common/random.ts";
import develop from "../core/player/develop.ts";
import generate from "../core/player/generate.ts";
import genJerseyNumber from "../core/player/genJerseyNumber.ts";
import injury from "../core/player/injury.ts";
import limitRating from "../core/player/limitRating.ts";
import name from "../core/player/name.ts";
import playerPos from "../core/player/pos.ts";

// For a player in the current league. The race comes from the league's player bio info, for the player's country.
const generateFace2 = async (country: string | undefined) => {
	const { race } = await name(
		country ? helpers.getCountry(country) : undefined,
	);
	return generateFace({ race });
};

// Just to show off a team's jersey, so it doesn't need a realistic race, and it doesn't depend on any league's player bio info. That matters because it's also used before a league exists, on the new league page.
const generateJerseyFace = () => {
	return generateFace();
};

// The customize player form sends its ratings as typed, so a rating can still be a string
const getAutoPos = (ratings: Readonly<Record<string, unknown>> | undefined) => {
	const boundedRatings: Record<string, unknown> = { ...ratings };
	for (const key of RATINGS) {
		boundedRatings[key] = limitRating(Number(boundedRatings[key]));
	}
	// Every rating was just bounded to a number
	return playerPos(boundedRatings as Parameters<typeof playerPos>[0]);
};

const getBornLoc = async (pid: number) => {
	const p = await idb.merged.players.get(pid);
	if (p) {
		return p.born.loc;
	}
};

const getJerseyNumberConflict = async ({
	pid,
	tid,
	jerseyNumber,
}: {
	pid: number | undefined;
	tid: number;
	jerseyNumber: string;
}) => {
	const conflicts = (
		await idb.cache.players.indexGetAll("playersByTid", tid)
	).filter((p) => {
		// Can't conflict with self
		if (p.pid === pid) {
			return false;
		}

		return helpers.getJerseyNumber(p) === jerseyNumber;
	});

	if (conflicts.length === 0) {
		const t = await idb.cache.teams.get(tid);
		if (t?.retiredJerseyNumbers) {
			for (const row of t.retiredJerseyNumbers) {
				if (row.number === jerseyNumber) {
					return {
						type: "retiredJerseyNumber" as const,
					};
				}
			}
		}

		// No player or retired jersey conflicts
		return;
	}

	if (conflicts.length === 1) {
		const p = conflicts[0]!;

		return {
			type: "player" as const,
			name: `${p.firstName} ${p.lastName}`,
			pid: p.pid,
		};
	}

	return {
		type: "multiple" as const,
	};
};

const getRandomCollege = async () => {
	// Don't use real country, since most have no colleges by default
	const { college } = await name("None");
	return college;
};

const getRandomCountry = async () => {
	const playerBioInfo = local.playerBioInfo ?? (await loadNames());

	// Equal odds of every country, otherwise it's too commonly USA - no fun!
	return withState(choice(playerBioInfo.frequencies)[0]);
};

const getRandomInjury = () => {
	return injury(DEFAULT_LEVEL);
};

const getRandomJerseyNumber = async ({
	pid,
	pos,
	tid,
}: {
	pid: number | undefined;
	pos: string;
	tid: number;
}) => {
	const jerseyNumber = await genJerseyNumber({
		pid,
		tid,
		ratings: [
			{
				pos,
			},
		],
		stats: [],
	});

	return jerseyNumber;
};

const getRandomName = async (country: string) => {
	const { firstName, lastName } = await name(helpers.getCountry(country));
	return { firstName, lastName };
};

const getRandomRatings = ({
	age,
	pos,
}: {
	age: number;
	pos: string | undefined;
}) => {
	// 100 tries to find a matching position
	let p;
	for (let i = 0; i < 100; i++) {
		p = generate(PLAYER.UNDRAFTED, 19, g.get("season"), false);
		if (p.ratings[0].pos === pos || pos === undefined) {
			break;
		}
	}
	assertDefined(p);

	develop(p, age - 19);

	const ratings: Record<string, unknown> = {};
	for (const key of RATINGS) {
		ratings[key] = p.ratings[0][key];
	}
	if (pos === undefined) {
		ratings.pos = p.ratings[0].pos;
	}
	return {
		hgt: p.hgt,
		ratings,
	};
};

export const playerBioApi = {
	getRandomCollege,
	getRandomCountry,
	getRandomInjury,
	getRandomJerseyNumber,
	getRandomName,
	getRandomRatings,
	getAutoPos,
	getBornLoc,
	generateFace: generateFace2,
	generateJerseyFace,
	getJerseyNumberConflict,
};

type PlayerBioApi = typeof playerBioApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends PlayerBioApi {}
}
