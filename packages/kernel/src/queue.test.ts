import { expect, test } from "vitest";
import { createQueue, resetQueues } from "./queue.ts";

const deferred = () => {
	let release: () => void = () => {};
	const promise = new Promise<void>((resolve) => {
		release = resolve;
	});
	return { promise, release };
};

test("jobs run one at a time in the order they were asked for", async () => {
	const queue = createQueue();
	const order: string[] = [];
	const gate = deferred();
	const slow = queue(async () => {
		order.push("slow start");
		await gate.promise;
		order.push("slow end");
	});
	const fast = queue(() => {
		order.push("fast");
		return Promise.resolve();
	});
	await Promise.resolve();
	expect(order).toEqual(["slow start"]);
	gate.release();
	await Promise.all([slow, fast]);
	expect(order).toEqual(["slow start", "slow end", "fast"]);
});

test("a failed job rejects its own caller and the next job still runs", async () => {
	const queue = createQueue();
	const failed = queue(() => Promise.reject(new Error("boom")));
	const next = queue(() => Promise.resolve(2));
	await expect(failed).rejects.toThrow("boom");
	await expect(next).resolves.toBe(2);
});

test("separate queues do not wait for each other", async () => {
	const first = createQueue();
	const second = createQueue();
	const gate = deferred();
	const blocked = first(() => gate.promise);
	await expect(second(() => Promise.resolve("done"))).resolves.toBe("done");
	gate.release();
	await blocked;
});

test("idle settles after the jobs asked for so far, failed or not", async () => {
	const queue = createQueue();
	const gate = deferred();
	const done: string[] = [];
	const first = queue(async () => {
		await gate.promise;
		done.push("first");
	});
	const failed = queue(() => Promise.reject(new Error("boom")));
	const idle = queue.idle().then(() => done.push("idle"));
	gate.release();
	await idle;
	await first;
	await expect(failed).rejects.toThrow("boom");
	expect(done).toEqual(["first", "idle"]);
});

test("reset lets the next job run although an earlier one never settles", async () => {
	const queue = createQueue();
	void queue(() => new Promise<void>(() => {}));
	queue.reset();
	await expect(queue(() => Promise.resolve("ran"))).resolves.toBe("ran");
});

test("resetQueues frees every live queue", async () => {
	const first = createQueue();
	const second = createQueue();
	void first(() => new Promise<void>(() => {}));
	void second(() => new Promise<void>(() => {}));
	resetQueues();
	await expect(first(() => Promise.resolve(1))).resolves.toBe(1);
	await expect(second(() => Promise.resolve(2))).resolves.toBe(2);
});
