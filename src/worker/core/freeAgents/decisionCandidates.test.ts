import { last, makeSeededRandom } from "@fne/kernel";
import { beforeAll, describe, expect, test } from "vitest";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import { getContractDemand } from "../contract/index.ts";
import { decisionCandidates } from "./getBest.ts";

const SEEDS = [1, 2, 3, 4, 5, 6];
const SCENARIOS_PER_SEED = 60;
const MAX_POOL = 300;
const POSITIONS = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "K"];
const SHARE_AT_MIN_CONTRACT = 0.5;
const SHARE_INJURED = 0.15;
const SIGNABLE_SHARES = [0, 0.02, 0.3, 0.9, 1];
const MAX_EXTRA_AMOUNT = 5000;

type Candidate = PlayerWithoutKey;

// The implementation before the signable players were kept by index, which the new one must match exactly
const referenceCandidates = (
	players: Candidate[],
	canSign: (p: Candidate) => boolean,
) => {
	const positionOf = (p: Candidate) => last(p.ratings).pos;
	const minContract = g.get("minContract");
	const endsPosition = (p: Candidate) =>
		getContractDemand(p).amount <= minContract && p.injury.gamesRemaining === 0;
	const signable = new Set(players.filter(canSign));
	if (signable.size === 0) {
		return [...signable];
	}
	const positions = new Set(Array.from(signable, positionOf));
	return players.filter(
		(p) => signable.has(p) || (positions.has(positionOf(p)) && endsPosition(p)),
	);
};

const makePlayer = (pid: number, random: () => number): Candidate => {
	const minContract = g.get("minContract");
	const amount =
		random() < SHARE_AT_MIN_CONTRACT
			? minContract
			: minContract + 1 + Math.floor(random() * MAX_EXTRA_AMOUNT);
	return {
		pid,
		ratings: [{ pos: POSITIONS[Math.floor(random() * POSITIONS.length)] }],
		contractDemand: { amount, exp: g.get("season") },
		injury: {
			type: "Healthy",
			gamesRemaining: random() < SHARE_INJURED ? 2 : 0,
		},
	} as unknown as Candidate;
};

// Signable or not is fixed per player, like makeCanSign, which reads nothing but the player. Each call is recorded, so both implementations can be shown to ask about the same players in the same order.
const recordingCanSign = (decided: Map<Candidate, boolean>) => {
	const calls: Candidate[] = [];
	const canSign = (p: Candidate) => {
		calls.push(p);
		return decided.get(p)!;
	};
	return { canSign, calls };
};

beforeAll(() => {
	resetG();
});

describe("decisionCandidates", () => {
	test.each(SEEDS)("matches the set based implementation, seed %i", (seed) => {
		const random = makeSeededRandom(seed);
		for (let i = 0; i < SCENARIOS_PER_SEED; i += 1) {
			const size = Math.floor(random() * MAX_POOL);
			const players = Array.from({ length: size }, (_, pid) =>
				makePlayer(pid, random),
			);
			const share = SIGNABLE_SHARES[i % SIGNABLE_SHARES.length]!;
			const decided = new Map(players.map((p) => [p, random() < share]));
			const actual = recordingCanSign(decided);
			const expected = recordingCanSign(decided);
			expect(decisionCandidates(players, actual.canSign)).toEqual(
				referenceCandidates(players, expected.canSign),
			);
			expect(actual.calls).toEqual(expected.calls);
		}
	});
});
