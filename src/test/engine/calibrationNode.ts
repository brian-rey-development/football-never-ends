// The web tsconfig has no Node types, so the bench reads files and environment variables through this one module.
// @ts-expect-error No Node types in the web tsconfig
import fs from "node:fs/promises";
// @ts-expect-error No Node types in the web tsconfig
import path from "node:path";
// @ts-expect-error No Node types in the web tsconfig
import process from "node:process";
// @ts-expect-error No Node types in the web tsconfig
import { pathToFileURL } from "node:url";

export const readText = async (url: URL): Promise<string> =>
	String(await fs.readFile(url, "utf8"));

export const writeText = async (url: URL, data: string): Promise<void> => {
	await fs.writeFile(url, data);
};

export const envVar = (name: string): string | undefined => {
	const value: unknown = process.env[name];
	return typeof value === "string" ? value : undefined;
};

const ENABLED_VALUES = new Set(["1", "true"]);

export const envFlag = (name: string) =>
	ENABLED_VALUES.has(envVar(name)?.toLowerCase() ?? "");

export const envInteger = (name: string): number | undefined => {
	const raw = envVar(name);
	if (raw === undefined) {
		return undefined;
	}
	const value = Number(raw);
	if (!Number.isInteger(value)) {
		throw new Error(`${name} must be an integer, got "${raw}"`);
	}
	return value;
};

export const fileUrl = (filePath: string): URL =>
	pathToFileURL(path.resolve(filePath)) as URL;
