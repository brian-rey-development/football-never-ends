import {
	hash32,
	RandomPurpose,
	streamFor,
	type RandomPurposeName,
} from "@fne/kernel";

export type RngPurpose = Exclude<RandomPurposeName, "reading" | "meeting">;

export const executiveRng = (seed: number, eid: number, purpose: RngPurpose) =>
	streamFor(RandomPurpose[purpose], seed, eid);

// A fresh stream for each season, so a GM's job review does not replay last season's draws
export const jobRng = (seed: number, eid: number, season: number) =>
	streamFor(RandomPurpose.job, seed, eid, season);

// One stream per person, moment and topic, so a meeting replays the same way and one topic never shares draws with another
export const meetingRng = (
	seed: number,
	eid: number,
	season: number,
	week: number,
	topicCode: number,
) => streamFor(RandomPurpose.meeting, seed, eid, season, week, topicCode);

// One stream per coach, season and player, so a judgment holds all season whoever else is on the roster
export const talentRng = (
	seed: number,
	eid: number,
	season: number,
	pid: number,
) => streamFor(RandomPurpose.talentEvaluation, seed, eid, season, pid);

const codesOf = (key: string) => [...key].map((c) => c.charCodeAt(0));

// One draw per person and key, so a public reading never jumps around between looks
export const readingRng = (seed: number, eid: number, key: string) =>
	streamFor(RandomPurpose.reading, seed, eid, ...codesOf(key));

// Each event gets its own stream. A fixed person id would replay one sequence, so the event is mixed into the id the stream is keyed on.
export const eventRng = (seed: number, eventKey: readonly number[]) =>
	executiveRng(seed, hash32([...eventKey]), "quotes");

export const sampleCumSum = <T>(
	rng: () => number,
	rows: readonly [T, number][],
): T => {
	const last = rows.at(-1)!;
	const target = rng() * last[1];
	const row = rows.find(([, cumulative]) => target < cumulative);
	return (row ?? last)[0];
};
