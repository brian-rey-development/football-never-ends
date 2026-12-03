// A deploy replaces the hashed chunks, so a tab opened before it fails to import a screen it has not loaded yet. Reloading fetches the new version, which has the chunk.
const RELOAD_KEY = "staleChunkReloadAt";

// A chunk that is still missing after a reload, or a network that is down, reloads at most once a minute and otherwise shows the error, so a tab never reloads in a loop
const RELOAD_WINDOW_MS = 60_000;

// Chrome, Firefox and Safari word a failed dynamic import differently
const CHUNK_LOAD_ERROR =
	/dynamically imported module|importing a module script failed/i;

type ReloadEnv = {
	storage: Pick<Storage, "getItem" | "setItem"> | undefined;
	now: () => number;
	reload: () => void;
};

const isChunkLoadError = (error: unknown) =>
	error instanceof Error && CHUNK_LOAD_ERROR.test(error.message);

// Storage can be missing or throw in a private window, and then the tab can't remember that it reloaded, so it does not reload at all
const claimReload = ({ storage, now }: ReloadEnv) => {
	try {
		const last = Number(storage?.getItem(RELOAD_KEY) ?? Number.NaN);
		if (storage === undefined || now() - last < RELOAD_WINDOW_MS) {
			return false;
		}
		storage.setItem(RELOAD_KEY, String(now()));
		return true;
	} catch {
		return false;
	}
};

const browserEnv = (): ReloadEnv => ({
	storage: typeof sessionStorage === "undefined" ? undefined : sessionStorage,
	now: Date.now,
	reload: () => window.location.reload(),
});

// The screen's component, or, when its chunk is gone, a reload of the page and a promise that never settles, so the error page does not flash before it
export const awaitChunk = async <T>(
	load: Promise<T>,
	env: ReloadEnv = browserEnv(),
): Promise<T> => {
	try {
		return await load;
	} catch (error) {
		if (!isChunkLoadError(error) || !claimReload(env)) {
			throw error;
		}
		env.reload();
		return new Promise<never>(() => {});
	}
};
