import { watch } from "chokidar";
import type { Update } from "./cli.ts";

export const makeNormalWatcher = ({
	build,
	outFilename,
	watchFiles,
}: {
	build: (signal: AbortSignal) => Promise<void>;
	outFilename: string;
	watchFiles: string | string[];
}) => {
	return async (update: Update) => {
		let abortController: AbortController | undefined;

		const buildWrapped = async () => {
			try {
				abortController?.abort();
				abortController = new AbortController();
				const { signal } = abortController;

				update(outFilename, { status: "spin" });

				await build(signal);
				if (signal.aborted) {
					return;
				}

				update(outFilename, { status: "success" });
			} catch (error) {
				update(outFilename, { status: "error", error });
			}
		};

		// "all" rather than "change" so adding/deleting files triggers a build too. ignoreInitial because otherwise there is an "add" event for every existing file on startup.
		const watcher = watch(watchFiles, { ignoreInitial: true });
		watcher.on("all", async () => {
			await buildWrapped();
		});

		await buildWrapped();
	};
};
