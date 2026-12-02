import { writeFileSync } from "node:fs";
import { batchFiles, buildPoolModule, rowListing } from "./poolModules.ts";

const importOne = (batchPath: string) => {
	const { target, count, text, contract } = buildPoolModule(batchPath);
	writeFileSync(target, text);
	console.log(`${count} frames written to ${target}`);
	for (const issue of contract) {
		console.log(`contract: ${issue}`);
		process.exitCode = 1;
	}
	console.log(rowListing(batchPath).join("\n"));
};

const paths = process.argv.slice(2);
for (const path of paths.length > 0 ? paths : batchFiles()) {
	importOne(path);
}
