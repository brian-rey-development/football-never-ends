import { writeFile } from "node:fs/promises";
import { Session } from "node:inspector/promises";

// Starts a V8 CPU profile and returns a function that stops it and writes it to outputPath, for opening in Chrome DevTools
export const startCpuProfile = async (outputPath: string) => {
	const session = new Session();
	session.connect();
	await session.post("Profiler.enable");
	await session.post("Profiler.start");
	return async () => {
		try {
			const { profile } = await session.post("Profiler.stop");
			await writeFile(outputPath, JSON.stringify(profile));
		} finally {
			session.disconnect();
		}
	};
};
