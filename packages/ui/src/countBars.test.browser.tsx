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
	test("flows the rows down the columns in order and keeps the rows at 0", async () => {
		const el = await render(
			<CountBars label="Board coverage" rows={ROWS} columns={2} />,
		);
		const columns = [...el.querySelectorAll("ul")].map((ul) =>
			[...ul.querySelectorAll(".ds-count-bar-label")].map((l) => l.textContent),
		);
		assert.deepStrictEqual(columns, [
			["QB", "RB", "WR"],
			["TE", "OL"],
		]);
		const values = [...el.querySelectorAll(".ds-count-bar-value")].map(
			(v) => v.textContent,
		);
		assert.deepStrictEqual(values, ["0", "1", "2", "3", "4"]);
		assert.strictEqual(
			el.querySelector("[role=group]")?.getAttribute("aria-label"),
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

	test("shows a row's note after its label", async () => {
		const el = await render(
			<CountBars
				label="Coverage"
				rows={[{ key: "CB", label: "CB", count: 0, note: "Need" }]}
			/>,
		);
		assert.strictEqual(
			el.querySelector(".ds-count-bar-label")?.textContent,
			"CBNeed",
		);
	});
});
