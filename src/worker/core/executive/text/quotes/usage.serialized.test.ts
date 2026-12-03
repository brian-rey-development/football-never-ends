import { assert, test } from "vitest";
import { deserializeQuoteUsage } from "./usage.ts";
import {
	defaultGameAttributes,
	gameAttributesKeysGameState,
} from "../../../../../common/defaultGameAttributes.ts";
import { gameAttributesSyncedToUi } from "../../../../../common/gameAttributesSyncedToUi.ts";

test("the default deserializes to an empty usage", () => {
	const usage = deserializeQuoteUsage(
		defaultGameAttributes.executiveQuoteUsage,
	);
	assert.strictEqual(usage.quotes, 0);
	assert.strictEqual(usage.league.size, 0);
	assert.strictEqual(usage.order.size, 0);
	assert.strictEqual(usage.gm.size, 0);
});

test("it is a game state key", () => {
	assert.include(gameAttributesKeysGameState, "executiveQuoteUsage");
});

test("it is not synced to the UI", () => {
	assert.notInclude(gameAttributesSyncedToUi, "executiveQuoteUsage");
});
