import { beforeEach, expect, test } from "vitest";
import type { TeamSeasonWithoutKey } from "../../../../common/types/team.ts";
import { resetG } from "../../../../test/helpers.ts";
import helpers from "../../../util/helpers.ts";
import { buildTeamSeasonsAndStats } from "./teamSeasons.ts";
import generate from "../../team/generate.ts";

beforeEach(() => {
	resetG();
});

test("a team season from a file with null team fields takes them from the team", () => {
	const t = generate(helpers.getTeamsDefault()[0]!);
	// JSON has no undefined, so a hand-edited league file leaves a missing field as null
	const fromFile = {
		season: 2016,
		region: null,
		abbrev: null,
		won: 3,
	} as unknown as TeamSeasonWithoutKey;
	const { teamSeasons } = buildTeamSeasonsAndStats(
		[t],
		[{ ...helpers.getTeamsDefault()[0]!, seasons: [fromFile] }],
	);
	expect(teamSeasons[0]).toMatchObject({
		region: t.region,
		abbrev: t.abbrev,
		won: 3,
	});
});
