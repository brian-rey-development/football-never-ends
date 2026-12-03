import { fnv1a } from "@fne/kernel";
import { reportError } from "./reportError.ts";
import { PWBHost } from "promise-worker-bi";

export const workerPath =
	__NODE_ENV === "production"
		? `/gen/worker-${window.bbgmVersion}.js`
		: "/gen/worker.js";
// In development the worker URL never changes, so a SharedWorker kept alive by any open tab would keep serving the old build to new tabs. Naming it after the build's contents gives every new build its own worker. Production URLs already carry the version.
const devWorkerName = () => {
	if (__NODE_ENV === "production") {
		return undefined;
	}
	try {
		const request = new XMLHttpRequest();
		request.open("GET", workerPath, false);
		request.send();
		return request.status === 200
			? fnv1a(request.responseText).toString(36)
			: undefined;
	} catch {
		return undefined;
	}
};

const worker = window.useSharedWorker
	? new SharedWorker(workerPath, { type: "module", name: devWorkerName() })
	: new Worker(workerPath, { type: "module" });

export const promiseWorker = new PWBHost(worker);

// For a message outside the promise protocol, which ignores it. A shared worker hears it on the port of this tab.
export const postToWorker = (message: unknown, transfer: MessagePort[]) => {
	const target = "port" in worker ? worker.port : worker;
	target.postMessage(message, transfer);
};

promiseWorker.addEventListener("error", ({ error }) => {
	console.error("Error from worker:");
	reportError(error);
});

// As of Chrome 152 (and possibly somewhat earlier versions), Chrome seems to kill a shared worker processe if it's idle for like 30 minutes, while not doing anything to the main process in the tab (no freeze/discard). This leaves no visible error message, but makes the entire app non functional. This code listens for the worker being killed and schedules a reload for the next time the page becomes visible. In theory could reactivate the worker instead, but state could be in a weird place.
// This is also helpful in Safari which seems to restart workers in some situations, possibly when a tab is suspended/restored. promise-worker-bi 6.0.4 also emits a "close" event in that case.
promiseWorker.addEventListener("close", () => {
	if (document.visibilityState === "visible") {
		window.location.reload();
	} else {
		document.addEventListener("visibilitychange", () => {
			if (document.visibilityState === "visible") {
				window.location.reload();
			}
		});
	}
});
