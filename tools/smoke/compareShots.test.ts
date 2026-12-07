import { assert, test } from "vitest";
import { compareShot } from "./compareShots.ts";

const png = (width: number, height: number, pixel: number) => {
	const bytes = Buffer.alloc(32);
	bytes.writeUInt32BE(width, 16);
	bytes.writeUInt32BE(height, 20);
	bytes.writeUInt8(pixel, 31);
	return bytes;
};

test("a shot with no earlier file is new", () => {
	assert.strictEqual(compareShot(undefined, png(10, 10, 0)), "new");
});

test("equal bytes are the same shot", () => {
	assert.strictEqual(compareShot(png(10, 10, 1), png(10, 10, 1)), "same");
});

test("other pixels at the same size are a changed shot", () => {
	assert.strictEqual(compareShot(png(10, 10, 1), png(10, 10, 2)), "changed");
});

test("a new height is a resized shot", () => {
	assert.strictEqual(compareShot(png(10, 10, 1), png(10, 12, 1)), "resized");
});
