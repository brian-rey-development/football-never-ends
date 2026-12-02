import { namesFootball } from "./lib/namesFootball.js";
import fs from "node:fs";
import path from "node:path";

const football = namesFootball();
fs.writeFileSync(
	path.join(import.meta.dirname, "names-manual/football.json"),
	JSON.stringify(football, null, 2),
);
