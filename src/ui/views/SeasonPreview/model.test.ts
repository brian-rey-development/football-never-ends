import { assert, describe, test } from "vitest";
import {
	abilityOf,
	lastSeasonText,
	movingTeams,
	potentialOf,
	summaryItems,
	type PreviewPlayer,
	type PreviewTeam,
	type PreviewView,
} from "./model.ts";

const team = (tid: number, dovr: number, lastSeason?: object) =>
	({
		tid,
		region: "City",
		name: `T${tid}`,
		ovr: 60,
		dovr,
		lastSeason,
	}) as unknown as PreviewTeam;

const player = (ratings: object) =>
	({
		pid: 1,
		firstName: "A",
		lastName: "B",
		abbrev: "ATL",
		ratings: { pos: "QB", ...ratings },
	}) as unknown as PreviewPlayer;

const view = (teams: Partial<PreviewView>) =>
	({
		teamsTop: [],
		teamsImproving: [],
		teamsDeclining: [],
		playersTop: [],
		playersTopRookies: [],
		...teams,
	}) as unknown as PreviewView;

describe("season preview model", () => {
	test("ability is the scouted interval and hidden potential stays unknown", () => {
		const p = player({ ovr: 70, ovrRange: [64, 77], pot: undefined });
		assert.deepEqual(abilityOf(p), { est: 70, lo: 64, hi: 77 });
		assert.strictEqual(potentialOf(p), undefined);
	});

	test("climbers and fallers share one table with their direction", () => {
		const moving = movingTeams(
			view({ teamsImproving: [team(1, 4)], teamsDeclining: [team(2, -3)] }),
		);
		assert.deepEqual(
			moving.map((t) => [t.tid, t.direction]),
			[
				[1, "Improving"],
				[2, "Declining"],
			],
		);
	});

	test("a first season has no climb item and no last season", () => {
		const items = summaryItems(view({ teamsTop: [team(1, 0)] }));
		assert.notInclude(
			items.map((item) => item.label),
			"Biggest climb",
		);
		assert.strictEqual(lastSeasonText(team(1, 0)), "First season");
		assert.strictEqual(
			lastSeasonText(
				team(1, 0, {
					won: 10,
					lost: 7,
					tied: 0,
					otl: 0,
					roundsWonText: "Made playoffs",
				}),
			),
			"10-7, made playoffs",
		);
	});
});
