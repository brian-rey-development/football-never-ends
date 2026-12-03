import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../../common/constants.ts";
import type { EventBBGM } from "../../../../../common/types/events.ts";
import type { Phase } from "../../../../../common/types/phase.ts";
import { eventMark } from "./build.ts";

const SEASON = 2030;
const EID = 77;

const signing = (type: "freeAgent" | "reSigned", phase?: Phase): EventBBGM => ({
	eid: EID,
	type,
	pids: [1],
	tids: [0],
	season: SEASON,
	...(phase === undefined ? {} : { phase }),
});

describe("eventMark dates a signing", () => {
	test("a free agent signing by its own phase", () => {
		assert.deepStrictEqual(eventMark(signing("freeAgent", PHASE.PRESEASON)), {
			season: SEASON,
			phase: PHASE.PRESEASON,
			eventEid: EID,
		});
	});

	test("a re-sign by its own phase", () => {
		assert.deepStrictEqual(
			eventMark(signing("reSigned", PHASE.RESIGN_PLAYERS)),
			{ season: SEASON, phase: PHASE.RESIGN_PLAYERS, eventEid: EID },
		);
	});

	test("a legacy free agent signing is placed in free agency", () => {
		assert.deepStrictEqual(eventMark(signing("freeAgent")), {
			season: SEASON,
			phase: PHASE.FREE_AGENCY,
			eventEid: EID,
		});
	});

	test("a legacy re-sign is placed in the re-signing phase", () => {
		assert.deepStrictEqual(eventMark(signing("reSigned")), {
			season: SEASON,
			phase: PHASE.RESIGN_PLAYERS,
			eventEid: EID,
		});
	});

	test("a legacy trade with no phase stays undated", () => {
		const trade: EventBBGM = {
			eid: EID,
			type: "trade",
			pids: [],
			dpids: [],
			tids: [0, 1],
			season: SEASON,
		};
		assert.isUndefined(eventMark(trade));
	});
});
