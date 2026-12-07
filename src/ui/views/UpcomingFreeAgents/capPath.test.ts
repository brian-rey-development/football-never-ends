import { describe, expect, test } from "vitest";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import { capPath, spaceAfterExpiry, spaceAfterResigning } from "./capPath.ts";

const player = (tid: number, asking: number, willing: boolean) =>
	({ tid, asking, currentMood: { willing } }) as unknown as MarketPlayer;

describe("cap path", () => {
	test("counts only the user's own willing players as re-sign asks", () => {
		const players = [
			player(3, 8000, true),
			player(3, 5000, false),
			player(7, 9000, true),
		];
		expect(
			capPath({ projectedCapSpace: 12000, expiringAmount: 20000 }, players, 3),
		).toEqual({ space: 12000, expiring: 20000, asks: 8000 });
	});

	test("the space after contracts end and after re-signing follow from the path", () => {
		const path = { space: 12000, expiring: 20000, asks: 8000 };
		expect(spaceAfterExpiry(path)).toBe(32000);
		expect(spaceAfterResigning(path)).toBe(24000);
	});
});
