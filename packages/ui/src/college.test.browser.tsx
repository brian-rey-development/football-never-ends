import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, assert, describe, test } from "vitest";
import {
	Brief,
	GlyphSheet,
	LeaderCell,
	ProductionLine,
	ProspectBoard,
	ProspectCell,
	RadiusSamples,
	ScoreSection,
	ScoreSections,
	ScoreTile,
	SeriesDot,
	SeriesPath,
	SpaceStep,
	StarRating,
	Swatch,
	SwatchGroup,
	TeamLabel,
	TypeSpecimen,
	UnderMark,
	WideOnly,
	type TileSide,
} from "./index.ts";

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

const side = (over: Partial<TileSide>): TileSide => ({
	team: { abbrev: "ORE" },
	name: "Oregon",
	href: "#ore",
	record: "11-2",
	points: 24,
	...over,
});

const BOX = { href: "#box", text: "Box score", label: "Box score, ORE at OSU" };

describe("college score tiles", () => {
	test("a tile marks the winning row and names the box score link", async () => {
		const el = await render(
			<ScoreTile
				away={side({ points: 24 })}
				home={side({ name: "Ohio State", points: 31 })}
				kind="Playoff"
				box={BOX}
			/>,
		);
		const rows = [...el.querySelectorAll(".cs-row")];
		assert.deepStrictEqual(
			rows.map((row) => row.getAttribute("data-won")),
			["false", "true"],
		);
		assert.strictEqual(
			el.querySelector(".cs-foot span")?.textContent,
			"Playoff",
		);
		const link = el.querySelector(".cs-foot a");
		assert.strictEqual(link?.getAttribute("aria-label"), BOX.label);
	});

	test("the rank column shows in both rows once either side is ranked", async () => {
		const ranked = { value: 3, label: "Ranked 3" };
		const el = await render(
			<ScoreTile
				away={side({ rank: ranked })}
				home={side({ points: 3 })}
				box={BOX}
			/>,
		);
		const slots = [...el.querySelectorAll(".cs-rank")];
		assert.strictEqual(slots.length, 2);
		assert.strictEqual(
			slots[0]?.querySelector("[aria-hidden]")?.textContent,
			"3",
		);
		assert.strictEqual(slots[1]?.textContent, "");
	});

	test("an unranked tile has no rank column", async () => {
		const el = await render(
			<ScoreTile away={side({})} home={side({})} box={BOX} />,
		);
		assert.strictEqual(el.querySelectorAll(".cs-rank").length, 0);
	});

	test("a section has a heading only when it is named", async () => {
		const el = await render(
			<ScoreSections>
				<ScoreSection heading="Semifinal">{null}</ScoreSection>
				<ScoreSection>{null}</ScoreSection>
			</ScoreSections>,
		);
		const sections = [...el.querySelectorAll(".cs-sections > .cs-section")];
		assert.strictEqual(sections.length, 2);
		assert.strictEqual(
			sections[0]?.querySelector("h3, h2, h4")?.textContent,
			"Semifinal",
		);
		assert.strictEqual(sections[1]?.children.length, 1);
		assert.isNotNull(sections[1]?.querySelector("ul.cs-grid"));
	});
});

describe("college board parts", () => {
	test("a prospect cell puts the mark on a disc before the name and the flag after", async () => {
		const el = await render(
			<ProspectBoard>
				<ProspectCell mark={<i data-id="mark" />} flag={<b data-id="flag" />}>
					Marcus Hale
				</ProspectCell>
			</ProspectBoard>,
		);
		const cell = el.querySelector(".cp-board > .cp-name.cp-prospect");
		assert.isNotNull(cell);
		const kids = [...(cell?.children ?? [])];
		assert.isTrue(kids[0]?.classList.contains("cp-disc"));
		assert.isNotNull(kids[0]?.querySelector("[data-id=mark]"));
		assert.strictEqual(kids[1]?.textContent, "Marcus Hale");
		assert.strictEqual(kids[2]?.getAttribute("data-id"), "flag");
	});

	test("a leader cell lets the name break and has no disc", async () => {
		const el = await render(
			<LeaderCell mark={<i data-id="mark" />}>Jordan Ames</LeaderCell>,
		);
		const cell = el.querySelector(".cp-name.col-leader");
		assert.isNull(cell?.querySelector(".cp-disc"));
		assert.strictEqual(cell?.children[0]?.getAttribute("data-id"), "mark");
		assert.strictEqual(cell?.children[1]?.textContent, "Jordan Ames");
	});

	test("a production line puts the separator between figures only", async () => {
		const el = await render(
			<ProductionLine
				parts={[
					{ value: 23, unit: "TKL" },
					{ value: 6, unit: "TFL" },
				]}
				separator=" / "
			/>,
		);
		const line = el.querySelector(".cp-production");
		assert.strictEqual(line?.textContent, "23 TKL / 6 TFL");
		assert.strictEqual(line?.querySelectorAll("b").length, 2);
	});
});

describe("college program parts", () => {
	test("star rating fills up to the count and says it in words", async () => {
		const el = await render(
			<StarRating count={4} max={5} label="4 of 5 stars" />,
		);
		const stars = el.querySelector(".cp-stars");
		assert.strictEqual(stars?.getAttribute("role"), "img");
		assert.strictEqual(stars?.getAttribute("aria-label"), "4 of 5 stars");
		assert.strictEqual(stars?.children.length, 5);
	});

	test("under mark is a sub line that clears the mark", async () => {
		const el = await render(<UnderMark>Big Ten East</UnderMark>);
		const line = el.querySelector("span");
		assert.strictEqual(line?.className, "ds-sub cp-under-mark");
	});
});

describe("narrow text", () => {
	test("brief renders both forms and wide only renders the long one", async () => {
		const el = await render(
			<>
				<Brief full="No. 3" brief="#3" />
				<WideOnly>Big Ten</WideOnly>
			</>,
		);
		assert.strictEqual(el.querySelectorAll(".ds-full").length, 2);
		assert.strictEqual(el.querySelector(".ds-brief")?.textContent, "#3");
	});

	test("a team label keeps its name and abbreviation as the two forms", async () => {
		const el = await render(
			<TeamLabel team={{ abbrev: "OSU" }} name="Ohio State" />,
		);
		assert.strictEqual(el.querySelector(".ds-full")?.textContent, "Ohio State");
		assert.strictEqual(el.querySelector(".ds-brief")?.textContent, "OSU");
	});
});

describe("catalog specimens", () => {
	test("a swatch draws its token and names it", async () => {
		const el = await render(
			<SwatchGroup title="Ink">
				<Swatch token="ink-3" />
			</SwatchGroup>,
		);
		assert.strictEqual(el.querySelector("h3.ds-section")?.textContent, "Ink");
		const chip = el.querySelector<HTMLElement>(".dsx-swatch i");
		assert.strictEqual(chip?.style.background, "var(--ink-3)");
		assert.strictEqual(
			el.querySelector(".dsx-swatch code")?.textContent,
			"ink-3",
		);
	});

	test("a type specimen names its step and sets the sample at it", async () => {
		const el = await render(
			<TypeSpecimen step="lg" usage="Heading" weight={600}>
				Sample
			</TypeSpecimen>,
		);
		assert.strictEqual(
			el.querySelector(".dsx-type code")?.textContent,
			"text-lg",
		);
		const sample = el.querySelector<HTMLElement>(".dsx-type > span:last-child");
		assert.strictEqual(sample?.style.fontSize, "var(--text-lg)");
		assert.strictEqual(sample?.style.fontWeight, "600");
	});

	test("space steps, radii and the glyph sheet carry their tokens", async () => {
		const el = await render(
			<>
				<SpaceStep token="space-3" />
				<RadiusSamples tokens={["radius-sm", "radius-lg"]} />
				<GlyphSheet>x</GlyphSheet>
			</>,
		);
		const bar = el.querySelector<HTMLElement>(".dsx-space i");
		assert.strictEqual(bar?.style.width, "var(--space-3)");
		assert.strictEqual(el.querySelectorAll(".dsx-radii i").length, 2);
		assert.strictEqual(el.querySelector(".ds-glyph-sheet")?.textContent, "x");
	});
});

describe("series marks", () => {
	test("a path and a dot take the tone of their series", async () => {
		const el = await render(
			<svg>
				<SeriesPath d="M0,0L1,1" />
				<SeriesPath d="M0,0L1,1" tone="muted" dashed />
				<SeriesDot cx={1} cy={2} />
				<SeriesDot cx={1} cy={2} r={5} tone="ink" />
			</svg>,
		);
		const paths = [...el.querySelectorAll("path")].map((p) =>
			p.getAttribute("class"),
		);
		assert.deepStrictEqual(paths, [
			"ds-series",
			"ds-series ds-series-muted ds-lines-dashed",
		]);
		const dots = [...el.querySelectorAll("circle")];
		assert.deepStrictEqual(
			dots.map((d) => [d.getAttribute("class"), d.getAttribute("r")]),
			[
				["ds-series-dot", "3"],
				["ds-series-dot ds-series-dot-ink", "5"],
			],
		);
	});
});
