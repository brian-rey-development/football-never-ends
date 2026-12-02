import fs from "node:fs/promises";
import path from "node:path";
import { minify } from "html-minifier-terser";
import { type ReplaceInfo } from "./replace.ts";
import { LOGO_SPINNER } from "../logo-spinners/render/constants.ts";

const genModulepreloads = async (modulepreloadPaths: string[]) => {
	const infos = [];
	for (const modulepreloadPath of modulepreloadPaths) {
		infos.push({
			path: modulepreloadPath,
			size: (await fs.stat(path.join("build", modulepreloadPath))).size,
		});
	}

	// Largest ones first, so they start loading earlier
	infos.sort((a, b) => b.size - a.size);

	return infos
		.map((info) => {
			return `<link rel="modulepreload" href="${info.path}">`;
		})
		.join("");
};

export const buildIndexHtml = async ({
	cssReplaces,
	modulepreloadPaths,
	signal,
	versionNumber,
	watch,
}: { versionNumber: string } & (
	| {
			cssReplaces?: undefined;
			modulepreloadPaths?: undefined;
			signal: AbortSignal;
			watch: true;
	  }
	| {
			cssReplaces: ReplaceInfo[];
			modulepreloadPaths: string[];
			signal?: undefined;
			watch: false;
	  }
)) => {
	let contents = await fs.readFile("public/index.html", "utf8");

	if (signal?.aborted) {
		return;
	}

	const allReplaces = [
		...(cssReplaces ?? []),
		{
			searchValue: "MODULEPRELOADS",
			replaceValue: modulepreloadPaths
				? await genModulepreloads(modulepreloadPaths)
				: "",
		},
		...(watch
			? [
					{
						searchValue: "-VERSION_NUMBER.js",
						replaceValue: ".js",
					},
					{
						searchValue: '-" + bbgmVersion + "',
						replaceValue: "",
					},
					{
						searchValue: /-CSS_HASH_(LIGHT|DARK)/g,
						replaceValue: "",
					},
				]
			: []),
		{
			searchValue: "VERSION_NUMBER",
			replaceValue: versionNumber,
		},
		{
			searchValue: "LOGO_SPINNER_FRAMES",
			replaceValue: String(LOGO_SPINNER.frames),
		},
		{
			searchValue: "LOGO_SPINNER_DURATION",
			replaceValue: `${LOGO_SPINNER.duration}s`,
		},
		{
			searchValue: "GAME_NAME",
			replaceValue: "Football Never Ends",
		},
		{
			searchValue: "SPORT",
			replaceValue: "football",
		},
	];

	for (const { searchValue, replaceValue } of allReplaces) {
		contents = contents.replaceAll(searchValue, replaceValue);
	}

	const minified = await minify(contents, {
		collapseBooleanAttributes: true,
		collapseWhitespace: true,
		minifyCSS: true,
		minifyJS: true,
		removeComments: true,
		useShortDoctype: true,
	});

	if (signal?.aborted) {
		return;
	}

	await fs.writeFile("build/index.html", minified, { signal });
};
