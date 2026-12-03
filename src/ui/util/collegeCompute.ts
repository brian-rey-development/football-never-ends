import {
	COLLEGE_WORKER_NAME,
	type CollegeWireMessage,
} from "../../common/collegeWorker.ts";
import { postToWorker, workerPath } from "./promiseWorker.ts";

let compute: Worker | undefined;

const canStartWorker = () =>
	typeof Worker !== "undefined" && typeof MessageChannel !== "undefined";

const wire = (college: CollegeWireMessage["college"]): CollegeWireMessage => ({
	college,
});

// The league worker asks for this when it has a college league and no worker to play its games ahead. The page starts a second instance of the worker bundle and hands each of the two one end of a channel, after which they talk without the page. A browser that cannot do this plays the college games in the league worker, as it did before.
export const offerCollegeChannel = () => {
	if (!canStartWorker()) {
		return;
	}
	// A worker of an earlier offer is one the league worker has given up or declined
	compute?.terminate();
	compute = new Worker(workerPath, {
		type: "module",
		name: COLLEGE_WORKER_NAME,
	});
	const { port1, port2 } = new MessageChannel();
	compute.postMessage(wire("serve"), [port1]);
	postToWorker(wire("channel"), [port2]);
};
