import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vitest/config";
import { JSON_FILENAMES } from "./jsonUrls.ts";

const GEN_PREFIX = "/gen/";
const JSON_SUFFIX = ".json";

// The production build copies data/*.json into build/gen. A browser test has no build, so its dev server answers the same URLs from data/ and the loader under test fetches what it fetches in production
export const serveGenJson = (
	dataDir = path.resolve(import.meta.dirname, "../../data"),
): Plugin => {
	const served = new Set<string>(Object.values(JSON_FILENAMES));
	return {
		name: "serve-gen-json",
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				const url = req.url?.split("?")[0] ?? "";
				const name = url.slice(GEN_PREFIX.length, -JSON_SUFFIX.length);
				if (
					!url.startsWith(GEN_PREFIX) ||
					!url.endsWith(JSON_SUFFIX) ||
					!served.has(name)
				) {
					next();
					return;
				}
				res.setHeader("Content-Type", "application/json");
				fs.createReadStream(path.join(dataDir, `${name}${JSON_SUFFIX}`)).pipe(
					res,
				);
			});
		},
	};
};
