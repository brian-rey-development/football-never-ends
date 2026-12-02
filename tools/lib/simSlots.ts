import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { availableParallelism, homedir, totalmem } from "node:os";
import { join } from "node:path";

// Every worktree and session on this machine shares these slots, so several calibration rounds started at once queue instead of pushing the machine into swap
const BYTES_PER_GB = 1024 ** 3;
// A ten season football league peaks near 2.5 GB
const BYTES_PER_LEAGUE = 3 * BYTES_PER_GB;
const BYTES_RESERVED = 6 * BYTES_PER_GB;
const CORES_RESERVED = 2;
const POLL_MS = 1000;
const SLOTS_ENV = "FNE_SIM_SLOTS";
const DIR_ENV = "FNE_SIM_SLOT_DIR";

export const defaultSlotDir = () =>
	process.env[DIR_ENV] ?? join(homedir(), ".cache", "fne-sim", "slots");

export const slotCount = (
	cores: number,
	memoryBytes: number,
	override: string | undefined,
) => {
	const fromEnv = Number(override);
	if (Number.isInteger(fromEnv) && fromEnv > 0) {
		return fromEnv;
	}
	const byMemory = Math.floor(
		(memoryBytes - BYTES_RESERVED) / BYTES_PER_LEAGUE,
	);
	return Math.max(1, Math.min(cores - CORES_RESERVED, byMemory));
};

const isAlive = (pid: number) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "EPERM";
	}
};

const holderOf = (path: string) => {
	try {
		return Number(readFileSync(path, "utf8"));
	} catch {
		return undefined;
	}
};

// wx fails when the file exists, which makes taking a slot atomic across processes
const tryTake = (path: string) => {
	try {
		writeFileSync(path, String(process.pid), { flag: "wx" });
		return true;
	} catch {
		return false;
	}
};

const freeIfAbandoned = (path: string) => {
	const holder = holderOf(path);
	if (holder !== undefined && !isAlive(holder)) {
		try {
			unlinkSync(path);
		} catch {
			// Another process freed it first
		}
	}
};

const takeAnySlot = (dir: string, count: number) => {
	for (let i = 0; i < count; i++) {
		const path = join(dir, `slot-${i}`);
		if (tryTake(path)) {
			return path;
		}
		freeIfAbandoned(path);
		if (tryTake(path)) {
			return path;
		}
	}
	return undefined;
};

const held = new Set<string>();

const release = (path: string) => {
	if (held.delete(path)) {
		try {
			unlinkSync(path);
		} catch {
			// Already gone
		}
	}
};

let exitHookInstalled = false;
const installExitHook = () => {
	if (exitHookInstalled) {
		return;
	}
	exitHookInstalled = true;
	process.on("exit", () => {
		for (const path of held) {
			release(path);
		}
	});
};

export type SlotOptions = {
	dir?: string;
	count?: number;
	onWait?: () => void;
	pollMs?: number;
};

const defaultCount = () =>
	slotCount(availableParallelism(), totalmem(), process.env[SLOTS_ENV]);

// Resolves to a function that gives the slot back
export const acquireSimSlot = async (options: SlotOptions = {}) => {
	const dir = options.dir ?? defaultSlotDir();
	const count = options.count ?? defaultCount();
	mkdirSync(dir, { recursive: true });
	installExitHook();
	let waited = false;
	for (;;) {
		const path = takeAnySlot(dir, count);
		if (path) {
			held.add(path);
			return () => release(path);
		}
		if (!waited) {
			waited = true;
			options.onWait?.();
		}
		await new Promise((resolve) =>
			setTimeout(resolve, options.pollMs ?? POLL_MS),
		);
	}
};

export const withSimSlot = async <T>(
	run: () => Promise<T>,
	options: SlotOptions = {},
): Promise<T> => {
	const releaseSlot = await acquireSimSlot(options);
	try {
		return await run();
	} finally {
		releaseSlot();
	}
};
