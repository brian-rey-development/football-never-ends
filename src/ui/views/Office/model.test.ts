import { assert, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import type { GmTask, Matter, MatterKey } from "../../../common/officeTypes.ts";
import { openText, pendingText, urgentCount, whenText } from "./model.ts";

const created = { season: 2026, phase: PHASE.PRESEASON };

const task = (id: number, done: boolean): GmTask => ({
	id,
	tid: 0,
	text: `task ${id}`,
	done,
	created,
});

const matter = (key: MatterKey, urgent: boolean): Matter => ({
	key,
	values: {},
	urgent,
	icon: "roster",
	link: ["roster"],
});

test("pending matters count every matter and the urgent ones apart", () => {
	const matters = [matter("cut", true), matter("sign", false)];
	assert.strictEqual(pendingText(matters), "2 pending");
	assert.strictEqual(urgentCount(matters), 1);
	assert.strictEqual(urgentCount([]), 0);
});

test("only unfinished tasks count as open", () => {
	assert.strictEqual(
		openText([task(1, false), task(2, true), task(3, true)]),
		"1 open",
	);
});

test("game time reads as the season and phase", () => {
	assert.strictEqual(whenText(created), "2026 preseason");
});
