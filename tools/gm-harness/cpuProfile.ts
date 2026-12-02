import { writeFile } from "node:fs/promises";
import { Session } from "node:inspector/promises";

const SAMPLING_INTERVAL_US = 1000;

// Records a V8 CPU profile until the returned function is called, which writes it to the path
export const startCpuProfile = async (path: string) => {
	const session = new Session();
	session.connect();
	await session.post("Profiler.enable");
	await session.post("Profiler.setSamplingInterval", {
		interval: SAMPLING_INTERVAL_US,
	});
	await session.post("Profiler.start");
	return async () => {
		const { profile } = await session.post("Profiler.stop");
		await writeFile(path, JSON.stringify(profile));
	};
};
