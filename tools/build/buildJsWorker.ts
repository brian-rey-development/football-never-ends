import { build } from "rolldown";
import { parentPort, workerData } from "node:worker_threads";
import { rolldownConfig } from "../lib/rolldownConfig.ts";
import type { JsonHashes } from "../lib/jsonUrls.ts";

const LODASH_BLACKLIST = [/^lodash$/, /^lodash-es/, /^lodash\//];

const BLACKLIST = {
	ui: [...LODASH_BLACKLIST, /\/worker/],
	worker: [...LODASH_BLACKLIST, /\/ui/, /^react/],
};

const buildFile = async (
	name: "ui" | "worker",
	versionNumber: string,
	jsonHashes: JsonHashes,
) => {
	let modulepreloadFilenames: string[] | undefined;
	const config = rolldownConfig(name, {
		nodeEnv: "production",
		blacklistOptions: BLACKLIST[name],
		jsonHashes,
		versionNumber,
		onModulepreloadFilenames: (filenames) => {
			modulepreloadFilenames = filenames;
		},
	});
	await build(config);

	if (modulepreloadFilenames === undefined) {
		throw new Error(`modulepreloadFilenames is undefined for ${name}`);
	}

	parentPort!.postMessage(modulepreloadFilenames);
};

const { name, versionNumber, jsonHashes } = workerData;

await buildFile(name, versionNumber, jsonHashes);
