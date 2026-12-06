import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, assert, describe, test } from "vitest";
import {
	BarList,
	Button,
	DisclosureButton,
	EmptyTrack,
	KeyGrade,
	ProgressStrip,
	StatGrid,
	Table,
	Tint,
	TrackFigure,
	type Column,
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

const Toggle = () => {
	const [open, setOpen] = useState(false);
	return (
		<DisclosureButton
			open={open}
			controls="more"
			onToggle={() => setOpen(!open)}
		>
			Show more
		</DisclosureButton>
	);
};

type Row = { season: number; value: number };

const COLUMNS: Column<Row>[] = [
	{
		key: "season",
		label: "Season",
		cell: (row) => row.season,
		total: "Career",
		note: "League",
	},
	{
		key: "value",
		label: "Value",
		cell: (row) => row.value,
		total: 30,
		note: 10,
	},
];

describe("scouting marks", () => {
	test("TrackFigure keeps the bar and its figures in one row", async () => {
		const el = await render(
			<TrackFigure text="55 to 70">
				<span className="ds-range" />
			</TrackFigure>,
		);
		assert.strictEqual(
			el.querySelector(".ds-trackfig-text")?.textContent,
			"55 to 70",
		);
		assert.isNotNull(el.querySelector(".ds-trackfig > .ds-range"));
	});

	test("EmptyTrack names itself and places the marker on the benchmark", async () => {
		const el = await render(<EmptyTrack label="No report" marker={62} />);
		const track = el.querySelector("[role=img]");
		assert.strictEqual(track?.getAttribute("aria-label"), "No report");
		assert.strictEqual(el.querySelector("em")?.style.left, "62%");
	});

	test("EmptyTrack draws no marker without a benchmark", async () => {
		const el = await render(<EmptyTrack label="No report" />);
		assert.isNull(el.querySelector("em"));
	});

	test("DisclosureButton reports its state to assistive technology", async () => {
		const el = await render(<Toggle />);
		const button = el.querySelector("button");
		assert.strictEqual(button?.getAttribute("aria-expanded"), "false");
		assert.strictEqual(button?.getAttribute("aria-controls"), "more");
		await act(() => button?.click());
		assert.strictEqual(button?.getAttribute("aria-expanded"), "true");
	});

	test("ProgressStrip fills the first segments", async () => {
		const el = await render(
			<ProgressStrip total={5} done={2} label="2 of 5 left" />,
		);
		const segments = [...el.querySelectorAll("li")];
		assert.strictEqual(segments.length, 5);
		assert.deepEqual(
			segments.map((li) => li.classList.contains("ds-progress-done")),
			[true, true, false, false, false],
		);
		assert.strictEqual(
			el.querySelector("ul")?.getAttribute("aria-label"),
			"2 of 5 left",
		);
	});

	test("Tint carries its step and its words", async () => {
		const el = await render(<Tint step={7}>12.5</Tint>);
		const mark = el.querySelector(".ds-tint-7");
		assert.strictEqual(mark?.textContent, "12.5");
	});

	test("KeyGrade hides a style sample from screen readers only when asked", async () => {
		const el = await render(
			<>
				<KeyGrade sample="Bold" hideSample>
					Key attribute
				</KeyGrade>
				<KeyGrade sample="A">within 5</KeyGrade>
			</>,
		);
		const samples = [...el.querySelectorAll("b")];
		assert.strictEqual(samples[0]?.getAttribute("aria-hidden"), "true");
		assert.isNull(samples[1]?.getAttribute("aria-hidden"));
	});

	test("Button block fills its container", async () => {
		const el = await render(<Button block>Request</Button>);
		assert.isTrue(
			el.querySelector("button")?.classList.contains("ds-btn-block") ?? false,
		);
	});
});

describe("table footer notes and slots", () => {
	test("a note column adds a muted second footer row after the totals", async () => {
		const el = await render(
			<Table
				columns={COLUMNS}
				rows={[{ season: 2025, value: 30 }]}
				rowKey={(row) => row.season}
			/>,
		);
		const rows = [...el.querySelectorAll("tfoot tr")];
		assert.strictEqual(rows.length, 2);
		assert.strictEqual(rows[0]?.textContent, "Career30");
		assert.strictEqual(rows[1]?.textContent, "League10");
		assert.isTrue(rows[1]?.classList.contains("ds-foot-note") ?? false);
	});

	test("a slot column marks its head and cells", async () => {
		const el = await render(
			<Table
				columns={[{ ...COLUMNS[0]!, slot: true }]}
				rows={[{ season: 2025, value: 1 }]}
				rowKey={(row) => row.season}
			/>,
		);
		assert.isNotNull(el.querySelector("th.ds-slot"));
		assert.isNotNull(el.querySelector("td.ds-slot"));
	});
});

describe("layout options", () => {
	test("BarList takes a fixed column set by name", async () => {
		const el = await render(
			<BarList label="Attributes" rows={[]} columns="grades" />,
		);
		assert.isNotNull(el.querySelector(".ds-barlist-grades"));
	});

	test("StatGrid names how its columns fold on a phone", async () => {
		const el = await render(
			<StatGrid
				items={[{ label: "Age", value: 25 }]}
				columns={3}
				phone="two"
			/>,
		);
		assert.isNotNull(el.querySelector(".ds-stats-phone-two"));
	});
});
