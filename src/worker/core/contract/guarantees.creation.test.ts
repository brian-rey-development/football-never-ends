import "fake-indexeddb/auto";
import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import { PHASE } from "../../../common/constants.ts";
import { guaranteedThroughFor } from "../../../common/contractGuarantees.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import { resetCache, resetG, saveWorkerState } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import {
	createContract,
	fillContractDefaults,
	refreshGuarantee,
	setGuarantee,
} from "./index.ts";
import { randomizeContracts } from "./randomizeContracts.ts";
import playerGenerate from "../player/generate.ts";
import sign from "../player/sign.ts";
import teamGenerate from "../team/generate.ts";

const SEASON = 2016;
const TID = 0;
const NUM_TEAMS = 2;
const PID = 1;
const STAR_AMOUNT = 30000;
const FIRST_ROUND = 1;
const SECOND_ROUND = 2;
const LATE_ROUND = 5;
const ROOKIE_YEARS = 4;

let restoreWorkerState = () => {};

beforeAll(() => {
	restoreWorkerState = saveWorkerState();
});

afterAll(() => restoreWorkerState());

const setup = async (phase: Phase, players: Player[] = []) => {
	resetG();
	g.setWithoutSavingToDB("numTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("numActiveTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("phase", phase);
	await resetCache({
		players,
		teams: helpers.getTeamsDefault().slice(0, NUM_TEAMS).map(teamGenerate),
	});
};

const expectedFor = (
	contract: {
		type: Parameters<typeof guaranteedThroughFor>[0]["type"];
		start: number;
		amounts: number[];
	},
	draftRound?: number,
) =>
	guaranteedThroughFor({
		...contract,
		draftRound,
		minContract: g.get("minContract"),
		maxContract: g.get("maxContract"),
	});

describe("createContract", () => {
	beforeEach(() => setup(PHASE.PRESEASON));

	test("a star's contract guarantees more than a minimum deal", () => {
		const star = createContract({
			contract: { amount: STAR_AMOUNT, exp: SEASON + 3 },
			type: "freeAgent",
		});
		const minimum = createContract({
			contract: { amount: g.get("minContract"), exp: SEASON + 3 },
			type: "freeAgent",
		});

		assert.strictEqual(star.guaranteedThrough, expectedFor(star));
		assert.strictEqual(minimum.guaranteedThrough, expectedFor(minimum));
		assert(star.guaranteedThrough! > minimum.guaranteedThrough!);
	});

	test("a rookie contract follows the draft round", () => {
		const through = (draftRound: number) =>
			createContract({
				contract: { amount: 5000, exp: SEASON + ROOKIE_YEARS - 1 },
				type: "rookie",
				draftRound,
			}).guaranteedThrough;

		assert.strictEqual(through(FIRST_ROUND), SEASON + ROOKIE_YEARS - 1);
		assert.strictEqual(through(SECOND_ROUND), SEASON + 1);
		assert.strictEqual(through(LATE_ROUND), SEASON - 1);
	});

	test("setGuarantee follows amounts that changed after creation", () => {
		const contract = createContract({
			contract: { amount: STAR_AMOUNT, exp: SEASON },
			type: "freeAgent",
		});
		contract.amounts = Array(ROOKIE_YEARS).fill(STAR_AMOUNT);

		setGuarantee(contract);

		assert.strictEqual(contract.guaranteedThrough, expectedFor(contract));
		assert(contract.guaranteedThrough! > SEASON);
	});
});

describe("refreshGuarantee", () => {
	beforeEach(() => setup(PHASE.PRESEASON));

	const longer = (contract: ReturnType<typeof createContract>) => {
		contract.amounts = Array(ROOKIE_YEARS).fill(STAR_AMOUNT);
	};

	test("follows seasons added to a contract that already has a guarantee", () => {
		const contract = createContract({
			contract: { amount: STAR_AMOUNT, exp: SEASON },
			type: "freeAgent",
		});
		const before = contract.guaranteedThrough;
		longer(contract);

		refreshGuarantee(contract);

		assert.strictEqual(contract.guaranteedThrough, expectedFor(contract));
		assert.notStrictEqual(contract.guaranteedThrough, before);
	});

	test("keeps a rookie contract on its draft round", () => {
		const contract = createContract({
			contract: { amount: STAR_AMOUNT, exp: SEASON },
			type: "rookie",
			draftRound: SECOND_ROUND,
		});
		assert.strictEqual(contract.guaranteedThrough, SEASON);
		longer(contract);

		refreshGuarantee(contract, SECOND_ROUND);

		assert.strictEqual(contract.guaranteedThrough, SEASON + 1);
	});

	test("leaves a legacy contract fully guaranteed", () => {
		const contract = createContract({
			contract: { amount: STAR_AMOUNT, exp: SEASON },
			type: "freeAgent",
		});
		delete contract.guaranteedThrough;
		longer(contract);

		refreshGuarantee(contract);

		assert.strictEqual(contract.guaranteedThrough, undefined);
	});
});

describe("fillContractDefaults", () => {
	const fill = (guaranteedThrough: unknown) =>
		fillContractDefaults({
			start: SEASON,
			amounts: [STAR_AMOUNT],
			guaranteedThrough,
		} as Parameters<typeof fillContractDefaults>[0]);

	test("keeps an integer guarantee", () => {
		assert.strictEqual(fill(SEASON).guaranteedThrough, SEASON);
	});

	test("drops anything else, which stays fully guaranteed", () => {
		for (const value of [null, "2016", 2016.5, undefined]) {
			assert.strictEqual("guaranteedThrough" in fill(value), false);
		}
	});
});

describe("signing", () => {
	// The players of a test are generated before its setup runs, and generating one reads the starting season
	beforeEach(() => resetG());

	const draftedPlayer = (round: number) => {
		const p = playerGenerate(TID, 22, SEASON, true);
		p.draft = { ...p.draft, round, year: SEASON, tid: TID };
		p.stats = [];
		delete p.contractDemand;
		p.contracts = [];
		return { ...p, pid: PID };
	};

	test("a free agent signing", async () => {
		await setup(PHASE.FREE_AGENCY, [{ ...draftedPlayer(0), tid: -1 }]);
		const p = await idb.cache.players.get(PID);
		assert(p);

		await sign(
			p,
			TID,
			{ amount: STAR_AMOUNT, exp: SEASON + 3 },
			g.get("phase"),
		);

		const contract = p.contracts.at(-1)!;
		assert.strictEqual(contract.type, "freeAgent");
		assert.strictEqual(contract.guaranteedThrough, expectedFor(contract));
	});

	test("a re-signing", async () => {
		await setup(PHASE.RESIGN_PLAYERS, [
			{
				...draftedPlayer(0),
				draft: { ...draftedPlayer(0).draft, year: SEASON - 3 },
			},
		]);
		const p = await idb.cache.players.get(PID);
		assert(p);

		await sign(
			p,
			TID,
			{ amount: STAR_AMOUNT, exp: SEASON + 3 },
			g.get("phase"),
		);

		const contract = p.contracts.at(-1)!;
		assert.strictEqual(contract.type, "reSign");
		assert.strictEqual(contract.guaranteedThrough, expectedFor(contract));
	});

	test("a drafted player's rookie contract uses his round", async () => {
		await setup(PHASE.DRAFT, [draftedPlayer(SECOND_ROUND)]);
		const p = await idb.cache.players.get(PID);
		assert(p);

		await sign(
			p,
			TID,
			{ amount: 5000, exp: SEASON + ROOKIE_YEARS, rookie: true },
			g.get("phase"),
		);

		const contract = p.contracts.at(-1)!;
		assert.strictEqual(contract.type, "rookie");
		assert.strictEqual(
			contract.guaranteedThrough,
			expectedFor(contract, SECOND_ROUND),
		);
	});
});

describe("randomizeContracts", () => {
	beforeEach(() => resetG());

	test("new contracts for players on teams carry a guarantee", async () => {
		const rookie = playerGenerate(TID, 22, SEASON - 1, true);
		rookie.draft = {
			...rookie.draft,
			round: SECOND_ROUND,
			year: SEASON - 1,
			tid: TID,
		};
		const veteran = playerGenerate(TID, 28, SEASON - 6, true);
		await setup(PHASE.PRESEASON, [
			{ ...rookie, pid: PID },
			{ ...veteran, pid: PID + 1 },
		]);

		await randomizeContracts();

		for (const pid of [PID, PID + 1]) {
			const p = await idb.cache.players.get(pid);
			assert(p);
			const contract = p.contracts.at(-1)!;
			assert.strictEqual(contract.start, SEASON);
			assert(contract.guaranteedThrough !== undefined, `player ${pid}`);
		}
		const rookieContract = (await idb.cache.players.get(PID))!.contracts.at(
			-1,
		)!;
		assert.strictEqual(rookieContract.type, "rookie");
		assert.strictEqual(
			rookieContract.guaranteedThrough,
			expectedFor(rookieContract, SECOND_ROUND),
		);
	});
});
