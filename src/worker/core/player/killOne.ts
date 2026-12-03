import retire from "./retire.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { Player } from "../../../common/types/player.ts";
import { defaultTragicDeaths } from "../../util/defaultTragicDeaths.ts";
import { choice } from "../../../common/random.ts";

const SUSPECTS = [
	"Miss Scarlet",
	"Professor Plum",
	"Mrs. Peacock",
	"Reverend Green",
	"Colonel Mustard",
	"Mrs. White",
];

const ROOMS = [
	"kitchen",
	"ballroom",
	"conservatory",
	"dining room",
	"cellar",
	"billiard room",
	"library",
	"lounge",
	"hall",
	"study",
];

const WEAPONS = [
	"candlestick",
	"dagger",
	"lead pipe",
	"revolver",
	"rope",
	"spanner",
];

const clueReason = () =>
	`PLAYER_NAME was killed by ${choice(SUSPECTS)}, in the ${choice(ROOMS)}, with the ${choice(WEAPONS)}.`;

const GIFTS = [
	"basketball shorts",
	"jerseys",
	"athletic socks",
	"knee sleeves",
	"elbow sleeves",
	"compression pants",
	"ankle braces",
	"knee braces",
	"cleats",
	"helmets",
	"shoulder pads",
];

const giftsReason = () => {
	const gift1 = choice(GIFTS);
	const gift2 = choice(GIFTS.filter((gift) => gift !== gift1));

	// Draco, an Athenian lawmaker, was reportedly smothered to death by gifts of cloaks and hats showered upon him by appreciative citizens
	return `PLAYER_NAME was smothered to death by gifts of ${gift1} and ${gift2} showered upon ${helpers.pronoun(
		g.get("gender"),
		"him",
	)} by appreciative fans.`;
};

const getReason = () => {
	const tragicDeaths = g.get("tragicDeaths") ?? defaultTragicDeaths;

	const reason = choice(tragicDeaths, (row) => row.frequency).reason;
	if (reason === "SPECIAL_CLUE") {
		return clueReason();
	}
	if (reason === "SPECIAL_GIFTS") {
		return giftsReason();
	}

	return reason;
};

// Pick a random team, then a random player on that team. Undefined can happen, with real rosters
const pickRandomVictim = async () => {
	const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
	const { tid } = choice(teams);
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const p = choice(players.filter((p) => !p.real));
	return p ? { p, tid } : undefined;
};

const fillReasonText = (reason: string, p: Player) =>
	reason
		.replace(
			"PLAYER_NAME",
			`<a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${
				p.lastName
			}</a>`,
		)
		.replace(/PRONOUN_(\w*)/g, (match, pronoun) => {
			return helpers.pronoun(g.get("gender"), pronoun);
		});

const logTragedy = (p: Player, tid: number, text: string, c: Conditions) =>
	logEvent(
		{
			type: "tragedy",
			text,
			showNotification: tid === g.get("userTid"),
			pids: [p.pid],
			tids: [tid],
			persistent: true,
			score: 20,
		},
		c,
	);

const killOne = async (conditions: Conditions, player?: Player) => {
	const victim = player
		? { p: player, tid: player.tid }
		: await pickRandomVictim();
	if (!victim) {
		return;
	}
	const { p, tid } = victim;

	await retire(p, conditions, { logRetiredEvent: false });
	const text = fillReasonText(getReason(), p);

	p.diedYear = g.get("season");
	await idb.cache.players.put(p);
	logTragedy(p, tid, text, conditions);
};

export default killOne;
