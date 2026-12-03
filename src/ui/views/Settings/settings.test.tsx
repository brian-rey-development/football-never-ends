import { expect, test } from "vitest";
import { copy } from "../../copy.ts";
import { settings } from "./settings.tsx";

type Labels = { name?: string; values?: Record<string, string> };
const ITEMS: Readonly<Record<string, Labels>> = copy.settings.items;

test("every setting has a name in the copy", () => {
	for (const setting of settings) {
		expect(setting.name, setting.key).toBeTruthy();
	}
});

test("every option of every setting has a label in the copy", () => {
	for (const setting of settings) {
		for (const option of setting.values ?? []) {
			const label = ITEMS[setting.key]?.values?.[option.key];
			const known = label !== undefined || option.value !== option.key;
			expect(known, `${setting.key}.${option.key}`).toBe(true);
		}
	}
});

test("the copy has no text for a setting that no longer exists", () => {
	const keys = new Set<string>(settings.map((setting) => setting.key));
	for (const key of Object.keys(ITEMS)) {
		expect(keys.has(key), key).toBe(true);
	}
});
