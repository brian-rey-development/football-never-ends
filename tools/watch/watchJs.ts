import { Worker } from "node:worker_threads";
import type { Update } from "./cli.ts";

export const watchJs = (update: Update) => {
	for (const name of ["ui", "worker"]) {
		const filename = `build/gen/${name}.js`;

		const worker = new Worker(new URL("watchJsWorker.ts", import.meta.url), {
			workerData: {
				name,
			},
		});

		worker.on("message", (message) => {
			if (message.type === "start") {
				update(filename, { status: "spin" });
			}
			if (message.type === "end") {
				update(filename, { status: "success" });
			}
			if (message.type === "error") {
				update(filename, { status: "error", error: message.error });
			}
		});
	}
};

// watchJs((filename, info) => console.log(filename, info));
