import { assert, test } from "vitest";
import { escapeHtml } from "./escapeHtml.ts";

test("escapes the five characters that can open markup or an attribute", () => {
	assert.strictEqual(
		escapeHtml(`<a href="x">Tom & Jerry's</a>`),
		"&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;",
	);
});

test("escapes an ampersand once, not again inside what it produced", () => {
	assert.strictEqual(escapeHtml("&lt;"), "&amp;lt;");
});

test("leaves plain text alone", () => {
	assert.strictEqual(escapeHtml("Ann Lee"), "Ann Lee");
	assert.strictEqual(escapeHtml(""), "");
});
