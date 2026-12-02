import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { JSON_SCHEMA_FILENAME } from "../build/createJsonSchemaFile.ts";
import { makeNormalWatcher } from "./makeNormalWatcher.ts";

const execFileAsync = promisify(execFile);

// The schema is built from many modules, and a module that was imported once keeps its old code, so each build runs in a fresh process
const WRITE_SCHEMA = `import("./tools/build/createJsonSchemaFile.ts").then((m) => m.createJsonSchemaFile())`;

export const watchJsonSchema = makeNormalWatcher({
	build: async (signal) => {
		await execFileAsync(
			process.execPath,
			["--input-type=module", "--eval", WRITE_SCHEMA],
			{ signal },
		);
	},
	outFilename: JSON_SCHEMA_FILENAME,
	watchFiles: ["tools/build/generateJsonSchema.ts", "tools/build/jsonSchema"],
});
