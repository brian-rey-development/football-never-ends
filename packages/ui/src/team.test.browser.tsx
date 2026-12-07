import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, assert, describe, test } from "vitest";
import { TeamGrid, TeamHero, type TeamSection } from "./index.ts";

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

const SECTIONS: TeamSection[] = [
	{
		label: "AFC",
		groups: [
			{
				label: "East",
				teams: [
					{ id: 4, name: "Buffalo Bills", mark: { abbrev: "BUF" } },
					{ id: 7, name: "Miami Dolphins", mark: { abbrev: "MIA" } },
				],
			},
		],
	},
	{
		label: "NFC",
		groups: [
			{
				label: "West",
				teams: [{ id: 9, name: "Seattle Seahawks", mark: { abbrev: "SEA" } }],
			},
		],
	},
];

describe("team picking", () => {
	test("TeamGrid names every logo, presses the picked one and reports a pick", async () => {
		const picks: number[] = [];
		const el = await render(
			<TeamGrid
				label="Teams"
				sections={SECTIONS}
				value={7}
				onChange={(id) => picks.push(id)}
			/>,
		);
		assert.strictEqual(
			el.querySelector("[role=group]")?.getAttribute("aria-label"),
			"Teams",
		);
		assert.deepEqual(
			[...el.querySelectorAll("h3")].map((h) => h.textContent),
			["AFC", "NFC"],
		);
		const buttons = [...el.querySelectorAll("button")];
		assert.deepEqual(
			buttons.map((b) => [b.getAttribute("aria-label"), b.title]),
			[
				["Buffalo Bills", "Buffalo Bills"],
				["Miami Dolphins", "Miami Dolphins"],
				["Seattle Seahawks", "Seattle Seahawks"],
			],
		);
		assert.deepEqual(
			buttons.map((b) => b.getAttribute("aria-pressed")),
			["false", "true", "false"],
		);
		await act(() => buttons[2]?.click());
		assert.deepEqual(picks, [9]);
	});

	test("TeamGrid disables every logo while the teams load", async () => {
		const el = await render(
			<TeamGrid
				label="Teams"
				sections={SECTIONS}
				value={4}
				onChange={() => undefined}
				disabled
			/>,
		);
		assert.isTrue([...el.querySelectorAll("button")].every((b) => b.disabled));
	});

	test("TeamHero shows the logo, the name and labeled facts", async () => {
		const el = await render(
			<TeamHero
				team={{ abbrev: "BUF", imgURL: "/buf.svg" }}
				name="Buffalo Bills"
				facts={[{ label: "Market", value: "1.1 million, 30th of 32" }]}
			/>,
		);
		assert.strictEqual(
			el.querySelector("img")?.getAttribute("src"),
			"/buf.svg",
		);
		assert.strictEqual(el.querySelector("h3")?.textContent, "Buffalo Bills");
		assert.strictEqual(el.querySelector("dt")?.textContent, "Market");
		assert.strictEqual(
			el.querySelector("dd")?.textContent,
			"1.1 million, 30th of 32",
		);
	});
});
