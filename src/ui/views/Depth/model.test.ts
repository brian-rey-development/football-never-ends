import { assert, describe, test } from "vitest";
import type { DepthPlayer } from "@fne/football";
import { isShownByDefault, mergeShown } from "./model.ts";

const player = (pid: number, pos: string) => ({ pid, pos }) as DepthPlayer;

const pids = (players: DepthPlayer[]) => players.map((p) => p.pid);

describe("isShownByDefault", () => {
	test("keeps the position's players and every starter, hides other backups", () => {
		assert.isTrue(isShownByDefault(player(1, "QB"), "QB", 5, 1));
		assert.isTrue(isShownByDefault(player(2, "WR"), "QB", 0, 1));
		assert.isFalse(isShownByDefault(player(3, "WR"), "QB", 1, 1));
	});

	test("returners come from any position", () => {
		assert.isTrue(isShownByDefault(player(4, "CB"), "KR", 9, 1));
	});
});

describe("mergeShown", () => {
	test("puts the reordered rows back into their slots and leaves hidden players in place", () => {
		const all = [
			player(1, "QB"),
			player(2, "WR"),
			player(3, "QB"),
			player(4, "RB"),
			player(5, "QB"),
		];
		const shown = [all[0]!, all[2]!, all[4]!];
		const reordered = [all[4]!, all[0]!, all[2]!];
		assert.deepStrictEqual(
			pids(mergeShown(all, shown, reordered)),
			[5, 2, 1, 4, 3],
		);
	});
});
