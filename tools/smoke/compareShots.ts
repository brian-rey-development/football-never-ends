import fs from "node:fs";
import path from "node:path";

export type ShotChange = "same" | "changed" | "resized" | "new";

// A PNG starts with an 8 byte signature and then the IHDR chunk, whose data opens with the width and height as 32 bit integers
const WIDTH_OFFSET = 16;
const HEIGHT_OFFSET = 20;

const sizeOf = (png: Buffer) =>
	`${png.readUInt32BE(WIDTH_OFFSET)}x${png.readUInt32BE(HEIGHT_OFFSET)}`;

// Playwright encodes the same pixels to the same bytes, so equal bytes mean an unchanged screen and a new size means the layout moved
export const compareShot = (
	before: Buffer | undefined,
	after: Buffer,
): ShotChange => {
	if (before === undefined) {
		return "new";
	}
	if (before.equals(after)) {
		return "same";
	}
	return sizeOf(before) === sizeOf(after) ? "changed" : "resized";
};

const readIfAny = (file: string) =>
	fs.existsSync(file) ? fs.readFileSync(file) : undefined;

const lineOf = (name: string, before: Buffer | undefined, after: Buffer) => {
	const change = compareShot(before, after);
	if (change === "same") {
		return undefined;
	}
	return change === "resized" && before
		? `${change}  ${name}  ${sizeOf(before)} -> ${sizeOf(after)}`
		: `${change}  ${name}`;
};

// Prints every shot of this run that differs from the same file in the before directory, then the count
export const reportChanges = (
	names: readonly string[],
	outDir: string,
	beforeDir: string,
) => {
	const lines = names
		.map((name) =>
			lineOf(
				name,
				readIfAny(path.join(beforeDir, name)),
				fs.readFileSync(path.join(outDir, name)),
			),
		)
		.filter((line) => line !== undefined);
	lines.forEach((line) => console.log(line));
	console.log(
		`compare  ${lines.length} of ${names.length} shots differ from ${beforeDir}`,
	);
};
