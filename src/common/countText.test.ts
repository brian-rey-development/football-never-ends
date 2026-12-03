import { assert, test } from "vitest";
import { countText } from "./countText.ts";

test("count and noun agree", () => {
	assert.equal(countText(1, "game"), "1 game");
	assert.equal(countText(2, "game"), "2 games");
	assert.equal(countText(0, "injury", "injuries"), "0 injuries");
	assert.equal(countText(1200, "yard"), "1,200 yards");
});
