import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export const writeResult = async (path: string, data: unknown) => {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, JSON.stringify(data));
};
