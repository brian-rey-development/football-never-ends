import { Buffer } from "node:buffer";
import fs from "node:fs/promises";
import { promisify } from "node:util";
import { browserslistToTargets, transform } from "lightningcss";
import { PurgeCSS } from "purgecss";
import { render } from "sass-embedded";
import { fileHash } from "./fileHash.ts";
import { getBrowserslist } from "../lib/browserslist.ts";
import { type ReplaceInfo } from "./replace.ts";

export const buildCss = async (
	watch: boolean = false,
	signal?: AbortSignal,
) => {
	const filenames = ["light", "dark"];
	const rawCss = await Promise.all(
		filenames.map(async (filename) => {
			// sass-embedded is faster async, while sass is faster sync (but still slower than sass-embedded)
			const sassResult = await promisify(render)({
				file: `public/css/${filename}.scss`,
			});
			return sassResult!.css.toString();
		}),
	);
	if (signal?.aborted) {
		return;
	}

	const purgeCssResults = watch
		? []
		: await new PurgeCSS().purge({
				content: ["build/gen/*.js"],
				css: rawCss.map((raw) => ({ raw })),
				safelist: {
					greedy: [/^fi$/, /^fi-/, /^dark-select/, /^watch-active/],
				},
			});
	if (signal?.aborted) {
		return;
	}

	const replaces: ReplaceInfo[] | undefined = watch ? undefined : [];

	for (const [i, filename] of filenames.entries()) {
		let output;
		if (!watch) {
			const purgeCSSResult = purgeCssResults[i]!.css;

			const { code } = transform({
				filename: `${filename}.css`,
				code: Buffer.from(purgeCSSResult),
				minify: true,
				sourceMap: false,
				targets: browserslistToTargets(getBrowserslist()),
			});

			output = code.toString();
		} else {
			output = rawCss[i]!;
		}

		let outFilename;
		if (watch) {
			outFilename = `build/gen/${filename}.css`;
		} else {
			const hash = fileHash(output);
			outFilename = `build/gen/${filename}-${hash}.css`;

			replaces!.push({
				searchValue: `CSS_HASH_${filename.toUpperCase()}`,
				replaceValue: hash,
			});
		}

		await fs.writeFile(outFilename, output, { signal });
		if (signal?.aborted) {
			return;
		}
	}

	return replaces;
};
