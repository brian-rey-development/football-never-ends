type Queue = {
	reset: () => void;
};

const live = new Set<WeakRef<Queue>>();

/** Each queue runs its jobs one at a time, in the order they were asked for, and a failed job does not stop the next. `idle()` settles once every job asked for so far has finished. `reset()` forgets the jobs asked for so far, so the next job no longer waits for one that never settles. */
export const createQueue = () => {
	let tail: Promise<unknown> = Promise.resolve();
	const enqueue = <T>(run: () => Promise<T>): Promise<T> => {
		const job = tail.then(run);
		tail = job.catch(() => undefined);
		return job;
	};
	const queue = Object.assign(enqueue, {
		idle: () => tail.then(() => undefined),
		reset: () => {
			tail = Promise.resolve();
		},
	});
	live.add(new WeakRef<Queue>(queue));
	return queue;
};

/** Resets every queue that is still alive. Tests call it between files, since a job one file left hanging would block the next file's jobs on the same module-level queue. */
export const resetQueues = () => {
	for (const ref of live) {
		const queue = ref.deref();
		if (queue === undefined) {
			live.delete(ref);
			continue;
		}
		queue.reset();
	}
};
