import { buildCss } from "./buildCss.ts";
import { buildJs } from "./buildJs.ts";
import { buildSw } from "./buildSw.ts";
import { copyFiles } from "./copyFiles.ts";
import { buildIndexHtml } from "./buildIndexHtml.ts";
import { reset } from "./reset.ts";
import { createJsonSchemaFile } from "./createJsonSchemaFile.ts";

export const build = async (versionNumber: string) => {
	console.log(`Building football ${versionNumber}`);

	await reset();
	await copyFiles();
	await createJsonSchemaFile();

	const modulepreloadPaths = await buildJs(versionNumber);

	const cssReplaces = (await buildCss()) ?? [];
	await buildIndexHtml({
		cssReplaces,
		modulepreloadPaths,
		versionNumber,
		watch: false,
	});

	await buildSw();
};
