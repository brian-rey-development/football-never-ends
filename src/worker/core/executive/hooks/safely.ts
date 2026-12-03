import { createQueue } from "@fne/kernel";

export const safely = async (label: string, run: () => unknown) => {
	try {
		await run();
	} catch (error) {
		console.error(`Executive hook failed: ${label}`, error);
	}
};

export const serialized = createQueue();
