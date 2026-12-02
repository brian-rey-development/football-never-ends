import fs from "node:fs/promises";
import path from "node:path";

export const copyFiles = async (
	watch: boolean = false,
	signal?: AbortSignal,
) => {
	const filesToIgnore = [
		// Handled by buildIndexHtml
		"index.html",
	];
	if (watch) {
		// Remove service worker, so I don't have to deal with it being wonky in dev
		filesToIgnore.push("sw.js");
	}

	const prefixesToIgnore = [
		"football",

		// Handled by buildCss
		"css",
	];

	const filesIgnored = new Set();
	const prefixesIgnored = new Set();

	await fs.cp("public", "build", {
		filter: (filename) => {
			if (signal?.aborted) {
				return false;
			}

			for (const toIgnore of filesToIgnore) {
				if (filename === path.join("public", toIgnore)) {
					filesIgnored.add(toIgnore);
					return false;
				}
			}
			for (const toIgnore of prefixesToIgnore) {
				if (filename.startsWith(path.join("public", toIgnore))) {
					prefixesIgnored.add(toIgnore);
					return false;
				}
			}

			return true;
		},
		recursive: true,
	});

	if (signal?.aborted) {
		return;
	}

	// Make sure all of filesToIgnore/prefixesToIgnore were actually seen - if not, probably a bug!
	const excessFilenames = filesIgnored.symmetricDifference(
		new Set(filesToIgnore),
	);
	if (excessFilenames.size !== 0) {
		throw new Error(
			`filesIgnored and filesToIgnore are not the same: ${Array.from(excessFilenames).join(", ")}`,
		);
	}
	const excessPrefixes = prefixesIgnored.symmetricDifference(
		new Set(prefixesToIgnore),
	);
	if (excessPrefixes.size !== 0) {
		throw new Error(
			`prefixesIgnored and prefixesToIgnore are not the same: ${Array.from(excessPrefixes).join(", ")}`,
		);
	}

	await fs.cp("public/football", "build", {
		filter: (filename) => !signal?.aborted && !filename.includes(".gitignore"),
		recursive: true,
	});

	if (signal?.aborted) {
		return;
	}

	await fs.copyFile("data/names.json", "build/gen/names.json");
	if (signal?.aborted) {
		return;
	}

	await fs.copyFile("data/names-female.json", "build/gen/names-female.json");
	if (signal?.aborted) {
		return;
	}

	await fs.cp("node_modules/flag-icons/flags/4x3", "build/img/flags", {
		filter: () => !signal?.aborted,
		recursive: true,
	});
};
