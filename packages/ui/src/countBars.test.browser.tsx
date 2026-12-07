import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, assert, describe, test } from "vitest";
import { CountBars } from "./index.ts";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement | undefined;

const render = async (node: ReactNode) => {
	host = document.createElement("div");
	document.body.append(host);
	root = createRoot(host);
	await act(() => root?.render(node));
	return host;
};

afterEach(() => {
	act(() => root?.unmount());
	host?.remove();
});

const ROWS = ["QB", "RB", "WR", "TE", "OL"].map((pos, i) => ({
	key: pos,
	label: pos,
	count: i,
}));

describe("CountBars", () => {
	test("lists every row in order, the rows at 0 included", async () => {
		const el = await render(<CountBars label="Board coverage" rows={ROWS} />);
		const labels = [...el.querySelectorAll(".ds-count-bar-label")].map(
			(l) => l.textContent,
		);
		assert.deepStrictEqual(labels, ["QB", "RB", "WR", "TE", "OL"]);
		const values = [...el.querySelectorAll(".ds-count-bar-value")].map(
			(v) => v.textContent,
		);
		assert.deepStrictEqual(values, ["0", "1", "2", "3", "4"]);
		assert.strictEqual(
			el.querySelector("ul")?.getAttribute("aria-label"),
			"Board coverage",
		);
	});

	test("draws every bar on one scale, the largest count filling its track", async () => {
		const el = await render(<CountBars label="Coverage" rows={ROWS} />);
		const widths = [...el.querySelectorAll<HTMLElement>(".ds-meter > i")].map(
			(i) => i.style.width,
		);
		assert.deepStrictEqual(widths, ["0%", "25%", "50%", "75%", "100%"]);
	});

	test("a flagged row warns in color and says why to screen readers", async () => {
		const el = await render(
			<CountBars
				label="Coverage"
				rows={[{ key: "CB", label: "CB", count: 0, flag: "Need" }]}
			/>,
		);
		const label = el.querySelector(".ds-count-bar-label");
		assert.isTrue(label?.classList.contains("ds-count-bar-flagged"));
		assert.strictEqual(label?.textContent, "CB, Need");
		assert.strictEqual(el.querySelector("li")?.title, "Need");
	});
});
