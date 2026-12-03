import { assert, beforeAll, test } from "vitest";
import { applyRealTeamInfo } from "../../../common/applyRealTeamInfo.ts";
import generate from "./generate.ts";
import { resetG } from "../../../test/helpers.ts";
import { helpers } from "../../../common/helpers.ts";
import type { RealTeamInfo } from "../../../common/schemas.ts";

beforeAll(() => {
	resetG();
});

test("works with season", () => {
	const [firstTeam] = helpers.getTeamsDefault();
	assert.isDefined(firstTeam);
	const t = generate(firstTeam);
	t.srID = "foo";

	const realTeamInfo: RealTeamInfo = {
		foo: {
			abbrev: "FOO",
			region: "Foo",
			name: "Foofoo",
			pop: 2.5,
			colors: ["#000000", "#0000ff", "#ff0000"],
			jersey: "foo",
			imgURL: "/foo.png",
			seasons: {
				2014: {
					name: "Foo",
				},
				2016: {
					name: "Bar",
				},
			},
		},
	};

	applyRealTeamInfo(t, realTeamInfo, 2016);

	assert.strictEqual(t.abbrev, "FOO");
	assert.strictEqual(t.region, "Foo");
	assert.strictEqual(t.name, "Bar");
	assert.strictEqual(t.pop, 2.5);
	assert.deepStrictEqual(t.colors, ["#000000", "#0000ff", "#ff0000"]);
	assert.strictEqual(t.jersey, "foo");
	assert.strictEqual(t.imgURL, "/foo.png");
});

test("ignores future season", () => {
	const [firstTeam] = helpers.getTeamsDefault();
	assert.isDefined(firstTeam);
	const t = generate(firstTeam);
	t.srID = "foo";

	const realTeamInfo: RealTeamInfo = {
		foo: {
			abbrev: "FOO",
			region: "Foo",
			name: "Foofoo",
			pop: 2.5,
			colors: ["#000000", "#0000ff", "#ff0000"],
			jersey: "foo",
			imgURL: "/foo.png",
			seasons: {
				2014: {
					name: "Foo",
				},
				2016: {
					name: "Bar",
				},
			},
		},
	};

	applyRealTeamInfo(t, realTeamInfo, 2000);

	assert.strictEqual(t.abbrev, "FOO");
	assert.strictEqual(t.region, "Foo");
	assert.strictEqual(t.name, "Foofoo");
	assert.strictEqual(t.pop, 2.5);
	assert.deepStrictEqual(t.colors, ["#000000", "#0000ff", "#ff0000"]);
	assert.strictEqual(t.jersey, "foo");
	assert.strictEqual(t.imgURL, "/foo.png");
});
