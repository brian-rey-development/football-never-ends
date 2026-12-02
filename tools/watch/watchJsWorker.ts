import { parentPort, workerData } from "node:worker_threads";
import { watch } from "rolldown";
import { rolldownConfig } from "../lib/rolldownConfig.ts";

// ?? is just so this can be run as a standalone script, for testing
const name = workerData?.name ?? "worker";

const startWatcher = () => {
	const config = rolldownConfig(name, {
		nodeEnv: "development",
		postMessage(message) {
			parentPort?.postMessage(message);
		},
	});

	const watcher = watch(config);

	watcher.on("event", (event) => {
		if (event.code === "ERROR") {
			// In case "start" wasn't set from rolldown plugin yet
			parentPort?.postMessage({
				type: "start",
			});

			parentPort?.postMessage({
				type: "error",
				error: event.error,
			});

			// https://rollupjs.org/javascript-api/#rollup-watch and https://rolldown.rs/reference/Function.watch say to do this
			event.result.close();
		} else if (event.code === "BUNDLE_END") {
			// https://rollupjs.org/javascript-api/#rollup-watch and https://rolldown.rs/reference/Function.watch say to do this
			event.result.close();
		}
	});
};

startWatcher();
