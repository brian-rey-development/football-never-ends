import { createQueue } from "@fne/kernel";

const queue = createQueue();

let version = 0;

// Every write to the executives store goes through this one queue. The cache
// hops microtasks between a read and its put, and a reconcile awaits name
// loads between them, so any two overlapping read-modify-writes would each
// keep only their own change. Each run also moves the version that memoized
// reads of the store key on, failed runs included, since they may have written
// part of their change.
export const serializeExecutiveWrite = <T>(run: () => Promise<T>) =>
	queue(async () => {
		try {
			return await run();
		} finally {
			version += 1;
		}
	});

export const executiveVersion = () => version;

// For tests that write to the store directly
/** @internal tests that write to the store directly */
export const bumpExecutiveVersion = () => {
	version += 1;
};
