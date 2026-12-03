import { createQueue } from "@fne/kernel";
import * as pending from "../io/pending.ts";

export type Run = { discarded: () => boolean };

const queue = createQueue();

// A run owns the pending state while it works. Runs wait for each other, because two that read the same rosters would both recruit for them, and a run asked for before a discard stops, because what it staged so far is gone and the database may belong to another league by then.
export const exclusiveRun = <T>(work: (run: Run) => Promise<T>): Promise<T> => {
	const started = pending.epoch();
	const run = { discarded: () => pending.epoch() !== started };
	return queue(() => work(run));
};

// Says whether no discard has happened since the work was asked for
export type Alive = () => boolean;

// Work asked for before a discard is for a league that may be closed, or replaced by another, when its turn comes, so it is not started and gives nothing. Work that has started is handed `alive`, to ask after a read, because the next run it starts belongs to whichever league is open by then.
export const unlessDiscarded = <T>(job: (alive: Alive) => Promise<T>) => {
	const asked = pending.epoch();
	const alive: Alive = () => pending.epoch() === asked;
	return (): Promise<T | undefined> =>
		alive() ? job(alive) : Promise.resolve(undefined);
};

// A wait that lets queued work of the worker run. An awaited read of staged data does not, because it resolves without leaving the current task.
export const breathe = () =>
	new Promise<void>((resolve) => {
		setTimeout(resolve, 0);
	});
