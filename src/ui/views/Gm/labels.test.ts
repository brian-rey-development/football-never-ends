import { assert, test } from "vitest";
import { BACKGROUNDS } from "../../../common/executiveBackgrounds.ts";
import {
	BACKGROUND_LABEL,
	baseText,
	bestRecord,
	hiredIn,
	longestTenure,
	METRICS,
	recordText,
	tenureText,
	weekLabel,
	whenLabel,
	winRateText,
} from "./labels.ts";

const job = (won: number, lost: number, tied = 0) => ({
	seasons: won + lost > 0 ? 1 : 0,
	won,
	lost,
	tied,
	playoffAppearances: 0,
	titles: 0,
});

const gm = (
	name: string,
	start: number | undefined,
	won: number,
	lost: number,
) => ({
	firstName: name,
	lastName: "Smith",
	tenureStartSeason: start,
	job: job(won, lost),
});

test("record and win rate read as a record and a rounded share", () => {
	assert.equal(recordText(job(10, 7)), "10–7");
	assert.equal(recordText(job(9, 7, 1)), "9–7–1");
	assert.equal(recordText(job(0, 0)), "None");
	assert.equal(winRateText(job(9, 7, 1)), "56%");
	assert.equal(winRateText(job(0, 0)), undefined);
});

test("quote dates name the game week and leave the offseason to the occasion", () => {
	assert.equal(whenLabel(2030, 8), "2030, week 8");
	assert.equal(whenLabel(2030, 22), "2030");
	assert.equal(whenLabel(2030, 0), "2030");
	assert.equal(weekLabel(8), "Week 8");
	assert.equal(weekLabel(23), undefined);
});

test("league summary ignores GMs without a record or a tenure start", () => {
	const rows = [
		gm("A", 2020, 12, 5),
		gm("B", 2028, 0, 0),
		gm("C", undefined, 3, 14),
	];
	assert.equal(hiredIn(rows, 2028), 1);
	assert.deepEqual(longestTenure(rows), { name: "A Smith", seasons: 1 });
	assert.equal(bestRecord(rows)?.name, "A Smith");
});

test("the background label table covers every background and counts read in the singular", () => {
	assert.deepEqual(
		Object.keys(BACKGROUND_LABEL).toSorted(),
		[...BACKGROUNDS].toSorted(),
	);
	assert.equal(baseText(METRICS.firstsSent!, 1), "1 trade");
	assert.equal(baseText(METRICS.capShareQB!, 4), "4 players added");
});

test("tenure reads as the seasons with games played", () => {
	assert.equal(tenureText(0), "First season");
	assert.equal(tenureText(1), "1 season");
	assert.equal(tenureText(4), "4 seasons");
});

test("background labels are unique so two GMs do not read alike by accident", () => {
	assert.equal(
		new Set(Object.values(BACKGROUND_LABEL)).size,
		BACKGROUNDS.length,
	);
});
