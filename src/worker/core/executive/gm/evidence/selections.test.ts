import { assert, describe, test } from "vitest";
import {
	acquiredShare,
	avgSigningAmount,
	contractYears,
	draftAge,
} from "./selections.ts";
import type {
	EvidenceDraftPick,
	EvidenceInput,
	EvidenceSigning,
	EvidenceTrade,
} from "../../../../../common/executiveEvidenceTypes.ts";

const emptyInput = (): EvidenceInput => ({
	season: 2026,
	salaryCap: 200_000,
	tenureSeasons: 3,
	draftedCount: 0,
	trades: [],
	signings: [],
	draftPicks: [],
	reSigns: [],
	roster: [],
});

const pickAt = (age: number, pos = "WR"): EvidenceDraftPick => ({
	season: 2025,
	age,
	pos,
});

const signing = (
	pos: string,
	amount: number,
	years: number,
): EvidenceSigning => ({ season: 2025, age: 27, pos, amount, years });

const tradeFor = (...positions: string[]): EvidenceTrade => ({
	season: 2025,
	received: positions.map((pos, pid) => ({
		kind: "player" as const,
		pid,
		age: 26,
		pos,
	})),
	sent: [{ kind: "player", pid: 99, age: 30, pos: "QB" }],
});

describe("draftAge", () => {
	test("is the share of picks aged 22 or more", () => {
		const metric = draftAge({
			...emptyInput(),
			draftPicks: [pickAt(21), pickAt(22), pickAt(23), pickAt(21)],
		});
		assert.deepStrictEqual(metric, { key: "draftAge", value: 0.5, base: 4 });
	});

	test("is null with no picks", () => {
		assert.deepStrictEqual(draftAge(emptyInput()), {
			key: "draftAge",
			value: null,
			base: 0,
		});
	});
});

describe("acquiredShare", () => {
	const input: EvidenceInput = {
		...emptyInput(),
		draftPicks: [pickAt(21, "OL"), pickAt(21, "WR")],
		signings: [signing("OL", 1, 1), signing("QB", 1, 1)],
		trades: [tradeFor("OL", "DL", "CB"), tradeFor("DL")],
	};

	test("counts draft picks, signings and received players of the group over all three", () => {
		assert.deepStrictEqual(acquiredShare("OL", "acquiredShareOL")(input), {
			key: "acquiredShareOL",
			value: 3 / 8,
			base: 8,
		});
		assert.deepStrictEqual(acquiredShare("DL", "acquiredShareDL")(input), {
			key: "acquiredShareDL",
			value: 2 / 8,
			base: 8,
		});
	});

	test("does not count the players a trade sent away", () => {
		const metric = acquiredShare("QB", "acquiredShareQB")(input);
		assert.strictEqual(metric.value, 1 / 8);
	});

	test("is null with nothing acquired", () => {
		assert.deepStrictEqual(
			acquiredShare("QB", "acquiredShareQB")(emptyInput()),
			{ key: "acquiredShareQB", value: null, base: 0 },
		);
	});
});

describe("avgSigningAmount", () => {
	test("is the mean price of the signings, re-signs excluded", () => {
		const metric = avgSigningAmount({
			...emptyInput(),
			signings: [signing("WR", 1000, 2), signing("WR", 3000, 4)],
			reSigns: [{ season: 2025, amount: 90_000, years: 1 }],
		});
		assert.deepStrictEqual(metric, {
			key: "avgSigningAmount",
			value: 2000,
			base: 2,
		});
	});

	test("is null with no signings", () => {
		assert.isNull(avgSigningAmount(emptyInput()).value);
	});
});

describe("contractYears", () => {
	test("is the mean length over signings and re-signs", () => {
		const metric = contractYears({
			...emptyInput(),
			signings: [signing("WR", 1, 2), signing("WR", 1, 4)],
			reSigns: [{ season: 2025, amount: 1, years: 3 }],
		});
		assert.deepStrictEqual(metric, { key: "contractYears", value: 3, base: 3 });
	});

	test("is null with no contracts", () => {
		assert.deepStrictEqual(contractYears(emptyInput()), {
			key: "contractYears",
			value: null,
			base: 0,
		});
	});
});
