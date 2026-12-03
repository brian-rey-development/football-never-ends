import { PLAYER } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import madeHof from "./madeHof.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { Player } from "../../../common/types/player.ts";
import addAward from "./addAward.ts";
import { endContractEarly } from "../contract/index.ts";
import checkJerseyNumberRetirement from "./checkJerseyNumberRetirement.ts";

const logRetirement = (p: Player, conditions: Conditions) => {
	logEvent(
		{
			type: "retired",
			text: `<a href="${helpers.leagueUrl(["player", p.pid])}">${
				p.firstName
			} ${p.lastName}</a> retired.`,
			showNotification: false,
			pids: [p.pid],
			tids: [p.tid],
			score: p.tid >= 0 ? 10 : 0,
		},
		conditions,
	);
};

const hofText = (p: Player) =>
	`<a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${p.lastName}</a> was inducted into the <a href="${helpers.leagueUrl(["hall_of_fame"])}">Hall of Fame</a>.`;

const hofEvent = (p: Player, forceHofNotification: boolean) => ({
	type: "hallOfFame" as const,
	text: hofText(p),
	showNotification:
		p.statsTids.includes(g.get("userTid")) || forceHofNotification,
	pids: [p.pid],
	tids: p.statsTids,
	score: 20,
});

const inductIntoHof = (
	p: Player,
	conditions: Conditions,
	forceHofNotification: boolean,
) => {
	p.hof = 1;
	addAward(p, {
		season: g.get("season"),
		type: "Inducted into the Hall of Fame",
	});
	logEvent(hofEvent(p, forceHofNotification), conditions);
};

const markRetired = (p: Player) => {
	// Any remaining seasons on his contract won't be paid. Contracts owed by teams that released him are still owed.
	endContractEarly(p, {
		season: g.get("season"),
		phase: g.get("phase"),
	});
	delete p.contractDemand;

	p.tid = PLAYER.RETIRED;
	p.retiredYear = g.get("season");
	p.injury = {
		type: "Healthy",
		gamesRemaining: 0,
	};
	p.numDaysFreeAgent = 0;
	p.gamesUntilTradable = 0;
	delete p.numPlayersTradedAwayNormalized;
};

/**
 * Have a player retire, including all event and HOF bookkeeping.
 *
 * This just updates a player object. You need to write it to the database after.
 *
 * @memberOf core.player
 * @param {IDBTransaction} ot An IndexedDB transaction on events.
 * @param {Object} p Player object.
 * @return {Object} p Updated (retired) player object.
 */
type RetireOptions = {
	logRetiredEvent?: boolean;
	forceHofNotification?: boolean;
};

const retire = async (
	p: Player,
	conditions?: Conditions,
	options: RetireOptions = {},
) => {
	const { logRetiredEvent = true, forceHofNotification = false } = options;
	if (conditions && logRetiredEvent) {
		logRetirement(p, conditions);
	}

	// Add to Hall of Fame?
	if (conditions && !p.hof && madeHof(p)) {
		inductIntoHof(p, conditions, forceHofNotification);
	}

	markRetired(p);

	await checkJerseyNumberRetirement(p);
};

export default retire;
