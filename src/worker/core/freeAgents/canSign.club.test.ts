import { assert, beforeEach, describe, test } from "vitest";
import type { Player } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import { fillReserveOf, type ClubSituation } from "../team/clubSituation.ts";
import { makeCanSign } from "./canSign.ts";
import generate from "../player/generate.ts";

const TID = 0;
const ROSTER_SIZE = 40;
const AMOUNT = 3000;
const MARKET_RESERVE = 0.01;

const CLUB: ClubSituation = {
	strategy: "contending",
	marketPosition: 1,
	marketReserve: MARKET_RESERVE,
};

const playerAt = (pos: string, amount: number): Player => {
	const p = generate(TID, 26, g.get("season") - 4, true);
	last(p.ratings).pos = pos;
	p.contractDemand = { amount, exp: g.get("season") + 1 };
	return { ...p, pid: 1 };
};

const rosterOf = (pos: string) =>
	Array.from({ length: ROSTER_SIZE }, () => playerAt(pos, AMOUNT));

beforeEach(() => {
	resetG();
});

describe("makeCanSign with a club", () => {
	// The club's ceiling, with a roster of receivers and one more signing
	const clubCeiling = () =>
		g.get("salaryCap") * (1 - MARKET_RESERVE) - fillReserveOf(ROSTER_SIZE);

	test("without a club the ceiling is the cap", () => {
		const canSign = makeCanSign(
			rosterOf("WR"),
			g.get("salaryCap") - AMOUNT,
			undefined,
		);
		assert.isTrue(canSign(playerAt("WR", AMOUNT)));
		assert.isFalse(canSign(playerAt("WR", AMOUNT + 10)));
	});

	test("a club keeps back its market reserve and the cost of filling the roster", () => {
		const payroll = clubCeiling() - AMOUNT;
		const canSign = makeCanSign(rosterOf("QB"), payroll, undefined, CLUB);
		assert.isTrue(canSign(playerAt("WR", AMOUNT)));
		assert.isFalse(canSign(playerAt("WR", AMOUNT + 10)));
		assert.isBelow(clubCeiling(), g.get("salaryCap") - 5000);
	});

	test("a missing kicker is signed against the cap itself, and no other position is", () => {
		const payroll = clubCeiling();
		const canSign = makeCanSign(rosterOf("WR"), payroll, undefined, CLUB);
		assert.isTrue(canSign(playerAt("K", AMOUNT)));
		assert.isFalse(canSign(playerAt("WR", AMOUNT)));
		const full = makeCanSign(
			rosterOf("WR"),
			g.get("salaryCap"),
			undefined,
			CLUB,
		);
		assert.isFalse(full(playerAt("K", AMOUNT)));
	});
});
