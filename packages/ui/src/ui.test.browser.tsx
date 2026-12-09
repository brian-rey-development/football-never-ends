import { signed } from "@fne/kernel";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, assert, describe, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import {
	BarList,
	Button,
	Checkbox,
	Cluster,
	FormField,
	FormTable,
	FormGrid,
	Grow,
	InputGroup,
	Addon,
	Popover,
	ProgressBar,
	Switch,
	ValueField,
	Bracket,
	type BracketSeries,
	CountStrip,
	FieldRow,
	Table,
	Dialog,
	SideSheet,
	CellSelect,
	IconButton,
	IconText,
	SheetHead,
	KeyValues,
	StateMark,
	Menu,
	SplitButton,
	EntityHeader,
	Portrait,
	OddsBar,
	Notice,
	RadioGroup,
	PageHeader,
	PageTitleContext,
	type PageTitleReporter,
	Pairs,
	Panel,
	Prose,
	RangeBar,
	RangeCell,
	ScaleHead,
	Scoreboard,
	SeasonStrip,
	Tabs,
	TeamMark,
	TaskRemove,
	Text,
	Tip,
	Tooltip,
	lineText,
	outcomeOf,
	rangeText,
	recordText,
	roundRangeTo,
	trendOf,
	configureUiStrings,
	AnalyticsLayout,
	DecisionFlowLayout,
	ExplorerLayout,
	Metric,
	OverviewLayout,
	ProfileLayout,
	RangeEstimate,
	UndoToast,
	ViewStateRoute,
	WorkspaceLayout,
	WorkspacePane,
	useColumnChoice,
	usePages,
	useViewState,
	type Column,
	type UiStrings,
	GradeSegments,
} from "./index.ts";

const UI_STRINGS = {
	loading: "Loading",
	grade: {
		label: "{{value}} of {{max}}",
	},
	bracket: {
		champion: "Champion",
	},
	dialog: {
		close: "Close",
	},
	controls: {
		decrease: "Decrease {{label}}",
		increase: "Increase {{label}}",
	},
	countStrip: {
		summary: "{{label}}, {{count}} of {{target}}",
	},
	filters: "Filters",
	board: {
		at: "{{away}} at {{home}}",
	},
	pregame: {
		at: "at",
		comparison: "Team comparison",
		injuries: "Injury report",
		out: "Out",
		outOne: "Out 1 game",
		outMany: "Out {{n}} games",
		none: "No injuries",
	},
	pager: {
		label: "Pages",
		previous: "Previous",
		next: "Next",
		page: "{{page}} of {{pages}}",
		range: "{{from}}–{{to}} of {{total}}",
		atFirst: "Already on the first page",
		atLast: "Already on the last page",
	},
	table: {
		order: "Order",
		columns: "Columns",
		columnsLabel: "Columns shown",
		check: "Select {{name}}",
		checkAll: "Select all rows",
		actions: "Actions",
	},
	button: {
		busy: "In progress",
	},
	undo: {
		undo: "Undo",
		undone: "{{action}} undone",
		failed: "Could not undo {{action}}",
	},
	metric: {
		rank: "{{rank}} of {{count}}",
		vsAverage: "{{diff}} vs. league average",
		atAverage: "Level with the league average",
	},
	tip: {
		about: "About {{label}}",
	},
	format: {
		evenLine: "PK",
	},
	scoreStrip: {
		back: "Earlier games in the strip",
		forward: "More games",
		atStart: "No earlier games",
		atEnd: "No later games",
	},
	scatter: {
		dotMenu: "Actions for {{name}}",
		dotName: "{{name}} ({{team}})",
	},
	distribution: {
		median: "Median {{value}}",
	},
} satisfies UiStrings;

configureUiStrings(UI_STRINGS);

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

describe("format", () => {
	test("signed uses a true minus and drops the sign at zero", () => {
		assert.strictEqual(signed(0.123, 2), "+0.12");
		assert.strictEqual(signed(-0.04, 2), "−0.04");
		assert.strictEqual(signed(-0.001, 2), "0.00");
	});

	test("ranges, records and lines", () => {
		assert.strictEqual(rangeText(60, 75), "60–75");
		assert.strictEqual(rangeText(70, 70), "70");
		assert.strictEqual(recordText(8, 3), "8–3");
		assert.strictEqual(recordText(8, 3, 1), "8–3–1");
		assert.strictEqual(lineText(0.2), "PK");
		assert.strictEqual(lineText(-3.4), "−3.5");
		assert.strictEqual(lineText(7), "+7");
	});

	test("outcome and trend", () => {
		assert.strictEqual(outcomeOf("W, 27-20"), "win");
		assert.strictEqual(outcomeOf(""), undefined);
		assert.strictEqual(trendOf(-0.5, false), "better");
		assert.strictEqual(trendOf(2), "better");
		assert.strictEqual(trendOf(0), "neutral");
	});

	test("scouted ranges widen outward to five", () => {
		assert.deepEqual(roundRangeTo([62, 71], 5), [60, 75]);
		assert.deepEqual(roundRangeTo([60, 75], 5), [60, 75]);
	});
});

const SECTIONS = [
	{ id: "a", label: "Overview" },
	{ id: "b", label: "Stats" },
	{ id: "c", label: "Contract" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

const TabsHarness = () => {
	const [value, setValue] = useState<SectionId>("a");
	return (
		<Tabs
			label="Sections"
			items={[...SECTIONS]}
			value={value}
			onChange={setValue}
		/>
	);
};

describe("components", () => {
	test("Tabs move with arrow keys and wrap", async () => {
		const el = await render(<TabsHarness />);
		const tabs = () => [...el.querySelectorAll<HTMLElement>("[role=tab]")];
		const selected = () =>
			tabs().find((t) => t.getAttribute("aria-selected") === "true")
				?.textContent;
		const press = (key: string) =>
			act(() => {
				tabs()[0]?.dispatchEvent(
					new KeyboardEvent("keydown", { key, bubbles: true }),
				);
			});
		assert.strictEqual(selected(), "Overview");
		await press("ArrowLeft");
		assert.strictEqual(selected(), "Contract");
		await press("ArrowRight");
		assert.strictEqual(selected(), "Overview");
		assert.deepEqual(
			tabs().map((t) => t.tabIndex),
			[0, -1, -1],
		);
	});

	test("SeasonStrip links played games and lets an upcoming game be picked", async () => {
		const picked: string[] = [];
		const el = await render(
			<SeasonStrip
				label="Season"
				slots={[
					{
						key: 1,
						kind: "game",
						top: 1,
						bottom: "BOS",
						title: "Week 1 at BOS",
						mark: { kind: "link", href: "/box/1", content: "W" },
					},
					{ key: "tdl", kind: "event", content: "TD" },
					{
						key: 2,
						kind: "game",
						top: 2,
						bottom: "NYC",
						title: "Week 2 at NYC",
						mark: {
							kind: "pick",
							label: "Week 2 at NYC",
							selected: true,
							next: true,
							onPick: () => picked.push("2"),
						},
					},
				]}
			/>,
		);
		const link = el.querySelector<HTMLAnchorElement>("a");
		assert.strictEqual(link?.getAttribute("href"), "/box/1");
		const button = el.querySelector<HTMLButtonElement>("button");
		assert.strictEqual(button?.getAttribute("aria-pressed"), "true");
		assert.strictEqual(button?.getAttribute("aria-label"), "Week 2 at NYC");
		await act(() => button?.click());
		assert.deepEqual(picked, ["2"]);
		assert.strictEqual(el.querySelectorAll("li").length, 3);
	});

	test("OddsBar names both sides and marks the favorite", async () => {
		const el = await render(
			<OddsBar
				sides={[
					{ label: "BOS", text: "38%", value: 0.38, tone: "grey" },
					{ label: "ATL", text: "62%", value: 0.62, tone: "accent" },
				]}
			/>,
		);
		assert.strictEqual(
			el.querySelector(".ds-odds-fav")?.textContent,
			"ATL 62%",
		);
		assert.deepEqual(
			[...el.querySelectorAll("i")].map((bar) => bar.title),
			["BOS", "ATL"],
		);
	});

	test("IconButton is named by its label and runs its action", async () => {
		const clicks: string[] = [];
		const el = await render(
			<IconButton
				icon="star"
				label="Add to watchlist"
				onClick={() => clicks.push("watch")}
			/>,
		);
		const button = el.querySelector("button");
		assert.strictEqual(button?.getAttribute("aria-label"), "Add to watchlist");
		assert.strictEqual(button?.title, "Add to watchlist");
		await act(() => button?.click());
		assert.deepEqual(clicks, ["watch"]);
	});

	test("a disabled IconButton keeps its name, says why and does not run", async () => {
		const clicks: string[] = [];
		const el = await render(
			<IconButton
				icon="step"
				label="Next"
				disabled
				reason="Pause to step through one play at a time"
				onClick={() => clicks.push("next")}
			/>,
		);
		const button = el.querySelector("button");
		assert.strictEqual(button?.getAttribute("aria-label"), "Next");
		assert.strictEqual(button?.getAttribute("aria-disabled"), "true");
		await act(() => button?.click());
		assert.deepEqual(clicks, []);
	});

	test("TaskRemove names what it removes and does nothing while busy", async () => {
		const onClick = vi.fn();
		const el = await render(
			<TaskRemove label="Delete Call the agent" busy onClick={onClick} />,
		);
		const button = el.querySelector("button");
		assert.strictEqual(
			button?.getAttribute("aria-label"),
			"Delete Call the agent",
		);
		await act(() => button?.click());
		assert.strictEqual(onClick.mock.calls.length, 0);
	});

	test("CellSelect shows its choice as text over a labeled native select", async () => {
		const picked: string[] = [];
		const el = await render(
			<CellSelect
				label="BOS on day 3"
				shown="@ NYJ"
				value="nyj"
				onChange={(e) => picked.push(e.target.value)}
			>
				<option value="nyj">@ NYJ</option>
				<option value="mia">MIA</option>
			</CellSelect>,
		);
		assert.strictEqual(
			el.querySelector(".ds-cell-select > span")?.textContent,
			"@ NYJ",
		);
		const select = el.querySelector("select");
		assert.strictEqual(select?.getAttribute("aria-label"), "BOS on day 3");
		await userEvent.selectOptions(select!, "mia");
		assert.deepEqual(picked, ["mia"]);
	});

	test("SheetHead shows the name, labeled facts and the notice", async () => {
		const el = await render(
			<SheetHead
				title="Jordan Ellis"
				facts={[{ label: "Age", value: 27 }]}
				notice="Out 3 games"
			/>,
		);
		assert.strictEqual(el.querySelector("h2")?.textContent, "Jordan Ellis");
		assert.strictEqual(el.querySelector("dt")?.textContent, "Age");
		assert.strictEqual(
			el.querySelector(".ds-sheet-head-notice")?.textContent,
			"Out 3 games",
		);
		assert.strictEqual(el.querySelector(".ds-sheet-head-media"), null);
	});

	test("TeamMark prefers the small logo and falls back to the abbreviation", async () => {
		const el = await render(
			<>
				<TeamMark
					team={{
						abbrev: "ATL",
						imgURL: "/big.svg",
						imgURLSmall: "/small.svg",
					}}
					size="sm"
				/>
				<TeamMark
					team={{
						abbrev: "ATL",
						imgURL: "/big.svg",
						imgURLSmall: "/small.svg",
					}}
					size="xl"
				/>
				<TeamMark team={{ abbrev: "EXP", color: "#7a4b9c" }} />
			</>,
		);
		const imgs = [...el.querySelectorAll("img")].map((img) =>
			img.getAttribute("src"),
		);
		assert.deepEqual(imgs, ["/small.svg", "/big.svg"]);
		assert.strictEqual(el.querySelector(".ds-mark-text")?.textContent, "EXP");
	});

	test("Table marks the subject row, the sorted column and totals", async () => {
		type Row = { season: number; td: number };
		const columns: Column<Row>[] = [
			{
				key: "season",
				label: "Season",
				align: "left",
				cell: (r) => r.season,
				total: "Career",
			},
			{ key: "td", label: "TD", sortable: true, cell: (r) => r.td, total: 50 },
		];
		const el = await render(
			<Table
				columns={columns}
				rows={[
					{ season: 2025, td: 27 },
					{ season: 2026, td: 23 },
				]}
				rowKey={(r) => r.season}
				isSubject={(r) => r.season === 2026}
				sort={{ key: "td", dir: "desc", onSort: () => undefined }}
			/>,
		);
		assert.strictEqual(el.querySelectorAll("tr.ds-subject").length, 1);
		assert.strictEqual(
			el.querySelector("th[aria-sort]")?.getAttribute("aria-sort"),
			"descending",
		);
		assert.strictEqual(el.querySelector("tfoot td")?.textContent, "Career");
	});

	test("Tip shows its definition on focus and links it by id", async () => {
		const el = await render(
			<Panel title="Passing">
				<Tip tip="Expected points added per dropback">EPA</Tip>
			</Panel>,
		);
		const button = el.querySelector<HTMLButtonElement>(".ds-term button");
		const id = button?.getAttribute("aria-describedby") ?? "";
		const tip = document.getElementById(id);
		assert.strictEqual(tip?.getAttribute("role"), "tooltip");
		assert.strictEqual(tip?.parentElement, document.body);
		assert.isFalse(tip?.classList.contains("ds-tip-on"));
		await act(() => button?.focus());
		assert.isTrue(tip?.classList.contains("ds-tip-on"));
		await act(() => button?.blur());
		assert.isFalse(tip?.classList.contains("ds-tip-on"));
	});

	test("Tooltip wraps its child without a box and reports each opening once", async () => {
		const opened: string[] = [];
		const el = await render(
			<Panel title="Jerseys">
				<Tooltip tip="Hale, 2019-2024" onShow={() => opened.push("shown")}>
					<button type="button">12</button>
				</Tooltip>
			</Panel>,
		);
		const wrapper = el.querySelector(".ds-tooltip") as HTMLElement;
		const button = wrapper.querySelector("button") as HTMLButtonElement;
		assert.isNull(button.closest(".ds-term"));
		const id = wrapper.getAttribute("aria-describedby") ?? "";
		const tip = document.getElementById(id);
		assert.strictEqual(tip?.getAttribute("role"), "tooltip");
		assert.strictEqual(tip?.textContent, "Hale, 2019-2024");
		await act(() => button.focus());
		assert.isTrue(tip?.classList.contains("ds-tip-on"));
		await act(() => button.blur());
		assert.isFalse(tip?.classList.contains("ds-tip-on"));
		await userEvent.hover(button);
		await userEvent.click(button);
		assert.isTrue(tip?.classList.contains("ds-tip-on"));
		assert.deepEqual(opened, ["shown", "shown"]);
	});

	test("RangeBar names the rounded range for screen readers", async () => {
		const el = await render(<RangeBar range={[62, 71]} step={5} />);
		assert.strictEqual(
			el.querySelector(".ds-range")?.getAttribute("aria-label"),
			"60–75",
		);
	});

	test("ScaleHead puts tick labels under the column title", async () => {
		const el = await render(
			<ScaleHead label="Ability" values={[40, 100]} domain={[40, 100]} />,
		);
		assert.include(el.textContent, "Ability");
		assert.strictEqual(el.querySelectorAll(".ds-ticks > span").length, 2);
	});

	test("RangeCell holds a bar and its label", async () => {
		const el = await render(
			<RangeCell>
				<RangeBar range={[62, 71]} step={5} />
				60 to 75
			</RangeCell>,
		);
		assert.isNotNull(el.querySelector(".ds-cell-range .ds-range"));
	});

	test("a surface inside another surface throws", async () => {
		const original = console.error;
		console.error = () => undefined;
		let caught: unknown;
		try {
			await render(
				<Panel title="Outer">
					<Panel title="Inner">Nested</Panel>
				</Panel>,
			);
		} catch (error) {
			caught = error;
		} finally {
			console.error = original;
		}
		assert.match(String(caught), /Panel cannot be placed inside Panel/);
	});

	test("sibling surfaces are allowed", async () => {
		const el = await render(
			<>
				<EntityHeader title="Marcus Hale" />
				<Panel title="Stats">Rows</Panel>
			</>,
		);
		assert.strictEqual(el.querySelectorAll(".ds-panel, .ds-entity").length, 2);
	});

	test("EntityHeader facts are labeled pairs and details are plain lines", async () => {
		const el = await render(
			<EntityHeader
				title="Marcus Hale"
				facts={[
					{ label: "College", value: "USC" },
					{ label: "Drafted", value: "2024 round 1, pick 12" },
				]}
				details={["Signed for the season", "Healthy"]}
			/>,
		);
		const labels = [...el.querySelectorAll("dt")].map((dt) => dt.textContent);
		assert.deepStrictEqual(labels, ["College", "Drafted"]);
		assert.strictEqual(el.querySelectorAll(".ds-entity-details").length, 2);
		assert.notInclude(el.textContent ?? "", "\u00b7");
	});

	test("a Portrait in the media slot gets the portrait hook the header styles", async () => {
		const el = await render(
			<EntityHeader title="Marcus Hale" media={<Portrait>face</Portrait>} />,
		);
		assert.strictEqual(
			el.querySelectorAll(".ds-entity-media .ds-portrait").length,
			1,
		);
	});

	test("Pairs underline a label that has a tip and leave the others plain", async () => {
		const el = await render(
			<Pairs
				rows={[
					{ label: "Cap space", value: "$12.3M" },
					{
						label: "Roster needs",
						value: "QB, CB",
						tip: "Unfilled starting spots",
					},
				]}
			/>,
		);
		const terms = [...el.querySelectorAll("dt")].map((dt) => [
			dt.textContent,
			dt.querySelector(".ds-term button") !== null,
		]);
		assert.deepStrictEqual(terms, [
			["Cap space", false],
			["Roster needs", true],
		]);
	});

	test("Checkbox reports the new state, and a disabled one ignores clicks", async () => {
		const onChange = vi.fn();
		const el = await render(
			<>
				<Checkbox label="Auto ticket price" checked onChange={onChange} />
				<Checkbox label="Locked" checked={false} disabled onChange={onChange} />
			</>,
		);
		const [auto, locked] = [...el.querySelectorAll("input")];
		await act(() => auto?.click());
		await act(() => locked?.click());
		assert.deepStrictEqual(onChange.mock.calls, [[false]]);
		assert.strictEqual(
			el.querySelector("label")?.textContent,
			"Auto ticket price",
		);
	});

	test("Text signal tones keep their words and take the signal's class", async () => {
		const el = await render(
			<>
				<Text tone="worse">Over the cap</Text>
				<Text tone="alert">Below the salary floor</Text>
			</>,
		);
		const spans = [...el.querySelectorAll("span")].map((span) => [
			span.className,
			span.textContent,
		]);
		assert.deepStrictEqual(spans, [
			["ds-worse", "Over the cap"],
			["ds-alert-text", "Below the salary floor"],
		]);
	});

	test("Text clamp, Prose and FieldRow take their layout classes", async () => {
		const el = await render(
			<>
				<Text tone="sub" clamp={1}>
					One line
				</Text>
				<Text tone={undefined} clamp={2}>
					Two lines
				</Text>
				<Prose>
					<p>Letter</p>
				</Prose>
				<FieldRow>
					<select />
					<select />
				</FieldRow>
			</>,
		);
		assert.deepStrictEqual(
			[...el.querySelectorAll("span")].map((span) => span.className),
			["ds-sub ds-clamp-1", "ds-clamp"],
		);
		assert.strictEqual(el.querySelector(".ds-prose p")?.textContent, "Letter");
		assert.strictEqual(el.querySelector(".ds-field-row")?.children.length, 2);
	});

	test("BarList keeps label, bar and value in order and marks the subject", async () => {
		const el = await render(
			<BarList
				label="Salaries"
				rows={[
					{ key: "a", label: "Ortiz", bar: <i />, value: "$45M" },
					{
						key: "b",
						label: "Hale",
						bar: <i />,
						value: "$31.2M",
						subject: true,
					},
				]}
			/>,
		);
		const rows = el.querySelectorAll("[role=listitem]");
		assert.strictEqual(rows.length, 2);
		assert.strictEqual(rows[1]?.lastElementChild?.textContent, "$31.2M");
		assert.isTrue(rows[1]?.classList.contains("ds-barlist-subject"));
	});
});

type Person = { id: number; name: string; group: string };

const PEOPLE: Person[] = [
	{ id: 1, name: "Ann", group: "A" },
	{ id: 2, name: "Bo", group: "A" },
	{ id: 3, name: "Cy", group: "B" },
];

const PERSON_COLUMNS: Column<Person>[] = [
	{ key: "name", label: "Name", align: "left", cell: (p) => p.name },
];

describe("Table selection and groups", () => {
	test("a group row opens each group and rows select by click and Enter", async () => {
		const picked: number[] = [];
		const el = await render(
			<Table
				columns={PERSON_COLUMNS}
				rows={PEOPLE}
				rowKey={(p) => p.id}
				groupOf={(p) => ({ key: p.group, label: `Group ${p.group}` })}
				selection={{
					isSelected: (p) => p.id === 2,
					onSelect: (p) => picked.push(p.id),
				}}
			/>,
		);
		const groups = [...el.querySelectorAll(".ds-group-row")].map(
			(row) => row.textContent,
		);
		assert.deepEqual(groups, ["Group A", "Group B"]);
		const rows = el.querySelectorAll<HTMLTableRowElement>("tr.ds-selectable");
		assert.strictEqual(rows[1]?.getAttribute("aria-selected"), "true");
		await act(() => rows[0]?.click());
		await act(() => {
			rows[2]?.dispatchEvent(
				new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
			);
		});
		assert.deepEqual(picked, [1, 3]);
	});

	test("an empty list shows its message", async () => {
		const el = await render(
			<Table
				columns={PERSON_COLUMNS}
				rows={[]}
				rowKey={(p) => p.id}
				empty="Nobody here"
			/>,
		);
		assert.strictEqual(
			el.querySelector(".ds-empty")?.textContent,
			"Nobody here",
		);
	});
});

describe("forms", () => {
	test("FormField wraps its control without an id, so the label names it, and shows the error before the hint", async () => {
		const el = await render(
			<FormGrid columns={2}>
				<FormField label="Team name" hint="Shown on the schedule">
					<input type="text" />
				</FormField>
				<FormField label="Capacity" error="Below the minimum" hint="Seats">
					<input type="text" />
				</FormField>
			</FormGrid>,
		);
		const labels = [...el.querySelectorAll("label.ds-formfield")].map(
			(label) => [
				label.querySelector(".ds-formlabel")?.textContent,
				[...label.querySelectorAll(".ds-formhint")].map((n) => n.textContent),
			],
		);
		assert.deepStrictEqual(labels, [
			["Team name", ["Shown on the schedule"]],
			["Capacity", ["Below the minimum", "Seats"]],
		]);
		assert.strictEqual(el.querySelectorAll("label > input").length, 2);
	});

	test("RadioGroup reports the picked option and keeps each hint", async () => {
		const onChange = vi.fn();
		const el = await render(
			<RadioGroup
				label="Mode"
				value="one"
				onChange={onChange}
				options={[
					{ id: "one", label: "Single team", hint: "One team" },
					{ id: "many", label: "Multiple teams" },
				]}
			/>,
		);
		const [one, many] = [...el.querySelectorAll("input")];
		assert.isTrue(one?.checked);
		await act(() => many?.click());
		assert.deepStrictEqual(onChange.mock.calls, [["many"]]);
		assert.strictEqual(el.querySelector("legend")?.textContent, "Mode");
		assert.strictEqual(
			el.querySelector(".ds-radio .ds-formhint")?.textContent,
			"One team",
		);
	});

	test("Notice marks a warning with an icon and keeps its words", async () => {
		const el = await render(<Notice tone="warning">Deletes the league</Notice>);
		assert.strictEqual(
			el.querySelector("p")?.textContent,
			"Deletes the league",
		);
		assert.isNotNull(el.querySelector("p.ds-notice-warning > .ds-icon"));
	});

	test("Popover opens on its trigger and closes on Escape or an outside click", async () => {
		const el = await render(
			<>
				<Popover
					label="Colors"
					trigger={(props) => <button {...props}>Pick</button>}
				>
					<span>Hex value</span>
				</Popover>
				<p>Elsewhere</p>
			</>,
		);
		const button = el.querySelector("button") as HTMLButtonElement;
		assert.isNull(document.querySelector(".ds-popover"));
		await act(() => button.click());
		assert.strictEqual(
			document.querySelector(".ds-popover")?.textContent,
			"Hex value",
		);
		assert.strictEqual(button.getAttribute("aria-expanded"), "true");
		await userEvent.keyboard("{Escape}");
		assert.isNull(document.querySelector(".ds-popover"));
		await act(() => button.click());
		await userEvent.click(el.querySelector("p") as HTMLParagraphElement);
		assert.isNull(document.querySelector(".ds-popover"));
	});
});

describe("Table reorder", () => {
	const renderOrder = (orders: string[][]) =>
		render(
			<Table
				columns={PERSON_COLUMNS}
				rows={PEOPLE}
				rowKey={(p) => p.id}
				reorder={{
					onReorder: (rows) => orders.push(rows.map((p) => p.name)),
					handleLabel: (p) => `Move ${p.name}`,
					cut: 2,
				}}
			/>,
		);

	const handles = (el: HTMLElement) => [
		...el.querySelectorAll<HTMLButtonElement>("td.ds-handle button"),
	];

	test("Space lifts a row, an arrow moves it and Space drops it", async () => {
		const orders: string[][] = [];
		const el = await renderOrder(orders);
		handles(el)[0]?.focus();
		await userEvent.keyboard("[Space]");
		await userEvent.keyboard("[ArrowDown]");
		await userEvent.keyboard("[Space]");
		assert.deepEqual(orders, [["Bo", "Ann", "Cy"]]);
	});

	test("clicking two handles swaps the rows, clicking one twice cancels", async () => {
		const orders: string[][] = [];
		const el = await renderOrder(orders);
		await userEvent.click(handles(el)[1]!);
		assert.strictEqual(handles(el)[1]?.getAttribute("aria-pressed"), "true");
		await userEvent.click(handles(el)[1]!);
		assert.strictEqual(handles(el)[1]?.getAttribute("aria-pressed"), "false");
		await userEvent.click(handles(el)[0]!);
		await userEvent.click(handles(el)[2]!);
		assert.deepEqual(orders, [["Cy", "Bo", "Ann"]]);
	});

	test("the cut line sits under the last row that counts, and headers do not sort", async () => {
		const el = await renderOrder([]);
		const rows = [...el.querySelectorAll("tbody tr")];
		assert.deepEqual(
			rows.map((row) => row.classList.contains("ds-cut")),
			[false, true, false],
		);
		assert.strictEqual(el.querySelectorAll(".ds-sort").length, 0);
	});
});

describe("Table reorder with fixed and full width rows", () => {
	const renderFixed = () =>
		render(
			<Table
				columns={PERSON_COLUMNS}
				rows={PEOPLE}
				rowKey={(p) => p.id}
				reorder={{
					onReorder: () => undefined,
					handleLabel: (p) => `Move ${p.name}`,
					canMove: (p) => p.name !== "Ann",
				}}
				fullWidth={(p) => (p.name === "Cy" ? "Bye week" : undefined)}
			/>,
		);

	test("a fixed row has no handle and a full width row spans past its first cell", async () => {
		const el = await renderFixed();
		const rows = [...el.querySelectorAll("tbody tr")];
		assert.strictEqual(rows[0]?.querySelector("button"), null);
		assert.ok(rows[1]?.querySelector("button"));
		const last = [...(rows[2]?.querySelectorAll("td") ?? [])].at(-1);
		assert.strictEqual(last?.textContent, "Bye week");
		assert.strictEqual(
			last?.getAttribute("colspan"),
			String(PERSON_COLUMNS.length - 1),
		);
	});
});

describe("Menu", () => {
	test("opens, runs an item, puts destructive items last and skips disabled ones", async () => {
		const ran: string[] = [];
		const el = await render(
			<Menu
				label="Actions"
				items={[
					{
						id: "cut",
						label: "Release",
						icon: "release",
						danger: true,
						onSelect: () => ran.push("cut"),
					},
					{
						id: "view",
						label: "View",
						icon: "search",
						onSelect: () => ran.push("view"),
					},
					{
						id: "trade",
						label: "Trade",
						icon: "trade",
						disabled: true,
						onSelect: () => ran.push("trade"),
					},
				]}
			/>,
		);
		await act(() =>
			el.querySelector<HTMLButtonElement>(".ds-menu-button")?.click(),
		);
		// The open menu renders in a portal on the body, so no scrolling container clips it
		const items = [
			...document.querySelectorAll<HTMLElement>("[role=menuitem]"),
		];
		assert.deepEqual(
			items.map((item) => item.textContent),
			["View", "Trade", "Release"],
		);
		await act(() => items[1]?.click());
		await act(() => items[2]?.click());
		assert.deepEqual(ran, ["cut"]);
		assert.isNull(document.querySelector("[role=menu]"));
	});
});

describe("CountStrip", () => {
	test("each count names itself and toggles as a filter", async () => {
		const picked: string[] = [];
		const el = await render(
			<CountStrip
				label="Roster"
				active="LB"
				onSelect={(id) => picked.push(id)}
				groups={[
					{
						id: "d",
						label: "Defense",
						items: [{ id: "LB", label: "LB", count: 6, target: 7 }],
					},
				]}
			/>,
		);
		const button = el.querySelector<HTMLButtonElement>(".ds-count");
		assert.strictEqual(button?.getAttribute("aria-label"), "LB, 6 of 7");
		assert.strictEqual(button?.getAttribute("aria-pressed"), "true");
		assert.strictEqual(el.querySelectorAll(".ds-pip-open").length, 1);
		await act(() => button?.click());
		assert.deepEqual(picked, ["LB"]);
	});
});

describe("KeyValues", () => {
	test("a note prints under its label", async () => {
		const el = await render(
			<KeyValues
				items={[
					{ label: "Playoffs", value: "Up to 2 games out", note: "At 90%" },
				]}
			/>,
		);
		assert.strictEqual(
			el.querySelector("dt .ds-kv-note")?.textContent,
			"At 90%",
		);
	});
});

describe("Icons with meaning", () => {
	test("IconText keeps its words and hides the glyph from screen readers", async () => {
		const el = await render(<IconText icon="arrowUp">Improving</IconText>);
		assert.strictEqual(el.textContent, "Improving");
		assert.strictEqual(
			el.querySelector("svg")?.getAttribute("aria-hidden"),
			"true",
		);
	});

	test("StateMark names its state for screen readers and on hover", async () => {
		const el = await render(
			<StateMark icon="lock" label="Signed this season" />,
		);
		assert.strictEqual(
			el.querySelector("svg")?.getAttribute("aria-label"),
			"Signed this season",
		);
		assert.strictEqual(
			el.querySelector(".ds-state-mark")?.getAttribute("title"),
			"Signed this season",
		);
	});

	test("a mirrored bracket puts the final in the middle column with the champion under it", async () => {
		const card = (key: string): BracketSeries => ({
			key,
			teams: [
				{ key: `${key}1`, name: `${key} home`, outcome: "won" },
				{ key: `${key}2`, name: `${key} away`, outcome: "lost" },
			],
		});
		const el = await render(
			<Bracket
				label="Bracket"
				sides={["East", "West"]}
				champion="Atlanta"
				rounds={[
					{ key: "1", label: "Semifinals", series: [card("a"), card("b")] },
					{ key: "2", label: "Final", series: [card("c")] },
				]}
			/>,
		);
		const columns = [
			...el.querySelectorAll<HTMLElement>(".ds-bracket-slot"),
		].map((slot) => slot.style.gridColumn);
		assert.deepEqual(columns, ["1", "3", "2"]);
		assert.equal(el.querySelectorAll(".ds-bracket-round").length, 3);
		assert.include(
			el.querySelector(".ds-bracket-final .ds-bracket-champion")?.textContent,
			"Atlanta",
		);
	});

	test("a bye fills the empty row and an undrawn series stays blank", async () => {
		const el = await render(
			<Bracket
				label="Bracket"
				layout="forward"
				rounds={[
					{
						key: "1",
						label: "Round 1",
						series: [
							{
								key: "a",
								teams: [{ key: 1, name: "Atlanta" }, undefined],
								missing: "Bye",
							},
							{ key: "b", teams: [undefined, undefined], missing: "Bye" },
						],
					},
				]}
			/>,
		);
		const missing = [...el.querySelectorAll(".ds-bracket-missing")].map(
			(n) => n.textContent,
		);
		assert.deepEqual(missing, ["Bye", "", ""]);
		assert.equal(el.querySelectorAll(".ds-bracket-pending").length, 1);
	});

	test("a ranked bar list gives the place its own column, and the scale row keeps the columns aligned", async () => {
		const el = await render(
			<BarList
				label="Passing yards"
				scale={<span>scale</span>}
				rows={[1, 2].map((rank) => ({
					key: String(rank),
					rank,
					label: `Player ${rank}`,
					bar: null,
					value: rank,
				}))}
			/>,
		);
		assert.isNotNull(el.querySelector(".ds-barlist-ranked"));
		const ranks = [...el.querySelectorAll(".ds-barlist-rank")].map(
			(n) => n.textContent,
		);
		assert.deepEqual(ranks, ["1", "2"]);
		const rows = el.querySelectorAll(".ds-barlist-row");
		assert.equal(rows[2]?.children.length, rows[0]?.children.length);
	});
});

const DialogHarness = ({
	dismissible,
	footer,
}: {
	dismissible?: boolean;
	footer?: ReactNode;
}) => {
	const [open, setOpen] = useState(false);
	return (
		<>
			<button type="button" id="opener" onClick={() => setOpen(true)}>
				Open
			</button>
			<Dialog
				open={open}
				onClose={() => setOpen(false)}
				title="Release player"
				dismissible={dismissible}
				footer={footer}
			>
				<input id="reason" />
				<Tip tip="Cap charge">Dead cap</Tip>
			</Dialog>
		</>
	);
};

const openDialog = async () => {
	const opener = document.querySelector<HTMLButtonElement>("#opener");
	opener?.focus();
	await userEvent.click(opener!);
	return document.querySelector<HTMLDialogElement>("dialog")!;
};

describe("Dialog", () => {
	test("every size keeps its own width class", async () => {
		await render(
			<Dialog open size="xl" label="Review" onClose={() => undefined}>
				<p>Terms</p>
			</Dialog>,
		);
		assert.isTrue(
			document.body.querySelector("dialog")?.classList.contains("ds-dialog-xl"),
		);
	});

	test("opens as a modal, shows its content and closes from its button", async () => {
		let closed = 0;
		await render(
			<Dialog open label="Contract" onClose={() => (closed += 1)}>
				<p>Terms</p>
			</Dialog>,
		);
		// The dialog portals to the body, out of the render container
		const dialog = document.body.querySelector("dialog");
		assert.isTrue(dialog?.open);
		assert.strictEqual(dialog?.querySelector("p")?.textContent, "Terms");
		await act(() =>
			dialog?.querySelector<HTMLButtonElement>(".ds-dialog-close")?.click(),
		);
		assert.strictEqual(closed, 1);
	});

	test("names itself from its title and puts its footer under the content", async () => {
		await render(
			<DialogHarness footer={<button type="button">Release</button>} />,
		);
		const dialog = await openDialog();
		const heading = dialog.querySelector("h2");
		assert.strictEqual(heading?.textContent, "Release player");
		assert.strictEqual(dialog.getAttribute("aria-labelledby"), heading?.id);
		assert.strictEqual(dialog.getAttribute("aria-modal"), "true");
		assert.strictEqual(
			dialog.querySelector(".ds-dialog-footer button")?.textContent,
			"Release",
		);
	});

	test("moves focus into the content, closes on Escape and gives focus back", async () => {
		await render(<DialogHarness />);
		const dialog = await openDialog();
		assert.strictEqual(document.activeElement?.id, "reason");
		await userEvent.keyboard("[Escape]");
		assert.isFalse(dialog.open);
		assert.strictEqual(document.activeElement?.id, "opener");
	});

	test("closes when the backdrop is clicked but not when the content is", async () => {
		await render(<DialogHarness />);
		const dialog = await openDialog();
		await userEvent.click(dialog.querySelector("#reason")!);
		assert.isTrue(dialog.open);
		await userEvent.click(document.body, { position: { x: 4, y: 4 } });
		assert.isFalse(dialog.open);
	});

	test("stays open on Escape and the backdrop when it is not dismissible", async () => {
		await render(<DialogHarness dismissible={false} />);
		const dialog = await openDialog();
		assert.isNull(dialog.querySelector(".ds-dialog-close"));
		await userEvent.keyboard("[Escape]");
		await userEvent.click(document.body, { position: { x: 4, y: 4 } });
		assert.isTrue(dialog.open);
	});

	test("reopens when the browser closes it anyway and it is not dismissible", async () => {
		await render(<DialogHarness dismissible={false} />);
		const dialog = await openDialog();
		// A second Escape in a row is not cancelable, so the browser closes the native dialog the same way
		dialog.close();
		await vi.waitFor(() => assert.isTrue(dialog.open));
	});

	test("asks to close when the browser closes it and it is dismissible", async () => {
		let closed = 0;
		await render(
			<Dialog open label="Contract" onClose={() => (closed += 1)}>
				<p>Terms</p>
			</Dialog>,
		);
		document.querySelector("dialog")?.close();
		await vi.waitFor(() => assert.strictEqual(closed, 1));
	});

	test("shows a tooltip opened inside it above the page", async () => {
		await render(<DialogHarness />);
		const dialog = await openDialog();
		await userEvent.hover(dialog.querySelector(".ds-term button")!);
		assert.isNotNull(dialog.querySelector(".ds-tip-on"));
	});
});

const MENU_ITEMS = [
	{ id: "view", label: "View", icon: "search" as const, onSelect: () => {} },
];

const SheetHarness = () => {
	const [open, setOpen] = useState(false);
	return (
		<>
			<button type="button" id="opener" onClick={() => setOpen(true)}>
				Open
			</button>
			<SideSheet open={open} label="Player" onClose={() => setOpen(false)}>
				<Menu label="Actions" items={MENU_ITEMS} />
			</SideSheet>
		</>
	);
};

describe("Menu faces, shortcuts and SplitButton", () => {
	test("a face replaces the trigger content and a shortcut ends its row", async () => {
		let picked = 0;
		const el = await render(
			<Menu
				label="Switch"
				face={<span className="face">Arizona</span>}
				items={[
					{
						id: "league",
						label: "Switch league",
						icon: "league",
						href: "#league",
						shortcut: "Alt+L",
						onSelect: () => (picked += 1),
					},
				]}
			/>,
		);
		const trigger = el.querySelector<HTMLButtonElement>(".ds-menu-face");
		assert.strictEqual(trigger?.textContent, "Arizona");
		assert.isNull(trigger?.getAttribute("aria-label"));
		await act(() => trigger?.click());
		const link = document.querySelector<HTMLAnchorElement>("a[role=menuitem]");
		assert.strictEqual(
			link?.querySelector(".ds-menu-shortcut")?.textContent,
			"Alt+L",
		);
		await act(() => link?.click());
		assert.strictEqual(picked, 1);
		assert.isNull(document.querySelector("[role=menu]"));
	});

	test("SplitButton runs its main action and opens the rest from the caret", async () => {
		const ran: string[] = [];
		const el = await render(
			<SplitButton
				onClick={() => ran.push("main")}
				menuLabel="More ways to play"
				tone="alert"
				items={[
					{
						id: "week",
						label: "One week",
						icon: "fastForward",
						onSelect: () => ran.push("week"),
					},
				]}
			>
				Continue
			</SplitButton>,
		);
		assert.isTrue(
			el
				.querySelector(".ds-splitbutton")
				?.classList.contains("ds-splitbutton-alert"),
		);
		await act(() =>
			el.querySelector<HTMLButtonElement>(".ds-splitbutton-main")?.click(),
		);
		const caret = el.querySelector<HTMLButtonElement>(".ds-splitbutton-caret");
		assert.strictEqual(caret?.getAttribute("aria-label"), "More ways to play");
		await act(() => caret?.click());
		assert.strictEqual(caret?.getAttribute("aria-expanded"), "true");
		await act(() =>
			document.querySelector<HTMLButtonElement>("[role=menuitem]")?.click(),
		);
		assert.deepEqual(ran, ["main", "week"]);
	});
});

describe("Escape in a menu inside an overlay", () => {
	const openMenu = async () => {
		const button = document.querySelector<HTMLButtonElement>(".ds-menu-button");
		await userEvent.click(button!);
		assert.isNotNull(document.querySelector("[role=menu]"));
	};

	test("closes the menu and does not ask to close the dialog", async () => {
		let closed = 0;
		await render(
			<Dialog open label="Roster" onClose={() => (closed += 1)}>
				<Menu label="Actions" items={MENU_ITEMS} />
			</Dialog>,
		);
		await openMenu();
		await userEvent.keyboard("[Escape]");
		assert.isNull(document.querySelector("[role=menu]"));
		assert.strictEqual(closed, 0);
	});

	test("closes the menu and leaves the side sheet open, then a second Escape closes it", async () => {
		await render(<SheetHarness />);
		await userEvent.click(document.querySelector("#opener")!);
		await openMenu();
		await userEvent.keyboard("[Escape]");
		assert.isNull(document.querySelector("[role=menu]"));
		assert.isNotNull(document.querySelector("[role=dialog]"));
		await userEvent.keyboard("[Escape]");
		assert.isNull(document.querySelector("[role=dialog]"));
	});
});

describe("Scoreboard hero", () => {
	const side = (name: string, record: string) => ({
		abbrev: name.slice(0, 3).toUpperCase(),
		region: "City",
		name,
		record,
		score: 21,
	});

	test("sets the name and the record apart with spacing and no dot", async () => {
		const el = await render(
			<Scoreboard
				size="hero"
				game={{
					status: "live",
					detail: "Q3",
					sides: [side("Hawks", "8-3"), side("Bears", "5-6")],
				}}
			/>,
		);
		const sub = el.querySelector(".ds-board-sub");
		const parts = [...(sub?.querySelectorAll(".ds-board-sub-part") ?? [])];
		assert.deepEqual(
			parts.map((part) => part.textContent),
			["Hawks", "8-3"],
		);
		assert.notInclude(sub?.textContent ?? "", "·");
	});

	test("shows the full team name in a title, since a long one is cut short", async () => {
		const el = await render(
			<Scoreboard
				size="hero"
				game={{
					status: "live",
					detail: "Q3",
					sides: [side("Hawks", "8-3"), side("Bears", "5-6")],
				}}
			/>,
		);
		const titles = [...el.querySelectorAll(".ds-board-name")].map((name) =>
			name.getAttribute("title"),
		);
		assert.deepEqual(titles, ["City Hawks", "City Bears"]);
	});
});

describe("Page title", () => {
	const reporterOn = (page: { current: string }) => ({
		page: () => page.current,
		report: vi.fn(),
	});

	const Counter = ({ reporter }: { reporter: PageTitleReporter }) => {
		const [clicks, setClicks] = useState(0);
		return (
			<PageTitleContext value={reporter}>
				<PageHeader
					title="Team stats"
					actions={
						<button type="button" onClick={() => setClicks(clicks + 1)}>
							{clicks}
						</button>
					}
				/>
			</PageTitleContext>
		);
	};

	test("a PageHeader reports its title once per page, and again on a new page with the same title", async () => {
		const page = { current: "1:/l/1/team_stats/ATL" };
		const reporter = reporterOn(page);
		const el = await render(<Counter reporter={reporter} />);
		await act(() => el.querySelector("button")?.click());
		page.current = "2:/l/1/team_stats/BOS";
		await act(() => el.querySelector("button")?.click());
		assert.deepStrictEqual(reporter.report.mock.calls, [
			["Team stats"],
			["Team stats"],
		]);
	});

	test("an EntityHeader reports its title too", async () => {
		const reporter = reporterOn({ current: "1:/l/1/player/44" });
		await render(
			<PageTitleContext value={reporter}>
				<EntityHeader title="Marcus Hale" />
			</PageTitleContext>,
		);
		assert.deepStrictEqual(reporter.report.mock.calls, [["Marcus Hale"]]);
	});

	test("a header outside the app reports nothing and still renders", async () => {
		const el = await render(<PageHeader title="Free agents" />);
		assert.strictEqual(el.querySelector("h1")?.textContent, "Free agents");
	});
});

describe("form", () => {
	test("a FormField names its control through the label", async () => {
		const el = await render(
			<FormField label="Units" htmlFor="units" hint="Used everywhere">
				<select id="units" />
			</FormField>,
		);
		assert.strictEqual(el.querySelector("label")?.htmlFor, "units");
		assert.include(el.textContent ?? "", "Used everywhere");
	});

	test("a compact FormField keeps the wrapping label with the compact skin", async () => {
		const el = await render(
			<FormField compact label="Tag">
				<select />
			</FormField>,
		);
		const field = el.querySelector("label.ds-formfield");
		assert.isTrue(field?.classList.contains("ds-formfield-compact"));
		assert.strictEqual(
			field?.querySelector(".ds-formlabel")?.textContent,
			"Tag",
		);
	});

	test("a Switch flips through its native change event", async () => {
		const seen: boolean[] = [];
		const el = await render(
			<Switch
				label="Trade deadline"
				checked={false}
				onChange={(event) => seen.push(event.target.checked)}
			/>,
		);
		await act(() => el.querySelector("input")?.click());
		assert.deepStrictEqual(seen, [true]);
		assert.strictEqual(el.querySelector("input")?.role, "switch");
	});

	test("a ValueField shows its sign and unit around the input", async () => {
		const el = await render(
			<ValueField
				label="Salary cap"
				prefix="$"
				suffix="M"
				value="90"
				readOnly
			/>,
		);
		assert.strictEqual(el.textContent, "$M");
		assert.strictEqual(el.querySelector("input")?.value, "90");
	});

	test("an InputGroup joins its controls and addons", async () => {
		const el = await render(
			<FormGrid columns={2}>
				<InputGroup>
					<Addon>$</Addon>
					<ValueField label="Amount" value="1" readOnly />
				</InputGroup>
			</FormGrid>,
		);
		assert.ok(el.querySelector(".ds-inputgroup > .ds-addon"));
	});

	test("a ProgressBar reports its percent", async () => {
		const el = await render(<ProgressBar label="Creating" percent={40} />);
		assert.strictEqual(
			el.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow"),
			"40",
		);
	});
});

describe("popover", () => {
	test("opens on click and closes on Escape", async () => {
		const el = await render(
			<Popover label="Help" title="Redirects">
				Pick the phases
			</Popover>,
		);
		const button = el.querySelector("button");
		await act(() => button?.click());
		assert.ok(document.querySelector("[role=dialog] .ds-popover-title"));
		await act(() => {
			document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
		});
		assert.isNull(document.querySelector(".ds-popover"));
	});
});

describe("form table", () => {
	test("wraps a table of fields and marks an invalid field", async () => {
		const el = await render(
			<FormTable>
				<table className="ds-table">
					<tbody>
						<tr>
							<td>
								<ValueField label="Weight" value="x" aria-invalid readOnly />
							</td>
						</tr>
					</tbody>
				</table>
			</FormTable>,
		);
		assert.ok(el.querySelector(".ds-formtable .ds-table td .ds-field"));
		assert.strictEqual(
			el.querySelector("input")?.getAttribute("aria-invalid"),
			"true",
		);
	});
});

describe("cluster nowrap", () => {
	test("keeps one line when asked and wraps otherwise", async () => {
		const el = await render(
			<>
				<Cluster nowrap>
					<span>One</span>
				</Cluster>
				<Cluster>
					<span>Two</span>
				</Cluster>
			</>,
		);
		const [kept, free] = Array.from(el.querySelectorAll(".ds-cluster"));
		assert.isTrue(kept?.classList.contains("ds-cluster-nowrap"));
		assert.isFalse(free?.classList.contains("ds-cluster-nowrap"));
	});
});

describe("grow", () => {
	test("wraps its content in a block that takes the room beside its neighbours", async () => {
		const el = await render(
			<Grow>
				<span>Team menu</span>
			</Grow>,
		);
		assert.strictEqual(el.querySelector(".ds-grow")?.textContent, "Team menu");
	});
});

const injected: HTMLStyleElement[] = [];

afterEach(() => {
	injected.splice(0).forEach((style) => style.remove());
});

const STYLE_MODULE = "./index.scss?inline";

const loadStyles = async () => {
	const mod: unknown = await import(/* @vite-ignore */ STYLE_MODULE);
	if (
		typeof mod !== "object" ||
		mod === null ||
		!("default" in mod) ||
		typeof mod.default !== "string"
	) {
		throw new Error("The component styles did not load");
	}
	const style = document.createElement("style");
	style.textContent = mod.default;
	document.head.append(style);
	injected.push(style);
};

const remount = async (node: ReactNode) => {
	await act(() => root?.render(null));
	await act(() => root?.render(node));
};

const must = <T,>(value: T | null | undefined): T => {
	if (value === null || value === undefined) {
		throw new Error("Expected a value");
	}
	return value;
};

const HEADER = { title: "Prospects" };

describe("archetype layouts", () => {
	const layouts: [string, string, ReactNode][] = [
		[
			"overview",
			".ds-pagehead-title",
			<OverviewLayout
				key="overview"
				header={HEADER}
				figures={<span>One</span>}
				main={<span>Main</span>}
				side={<span>Side</span>}
			/>,
		],
		[
			"explorer",
			".ds-pagehead-title",
			<ExplorerLayout key="explorer" header={HEADER}>
				<span>List</span>
			</ExplorerLayout>,
		],
		[
			"workspace",
			".ds-pagehead-title",
			<WorkspaceLayout
				key="workspace"
				header={HEADER}
				primary={<WorkspacePane title="Pool">Rows</WorkspacePane>}
				secondary={<WorkspacePane title="Board">Rows</WorkspacePane>}
			/>,
		],
		[
			"profile",
			".ds-entity-title",
			<ProfileLayout
				key="profile"
				identity={{ name: HEADER.title }}
				side={<span>Side</span>}
				main={<span>Main</span>}
			/>,
		],
		[
			"analytics",
			".ds-pagehead-title",
			<AnalyticsLayout
				key="analytics"
				header={HEADER}
				chart={<span>Chart</span>}
			>
				<span>Table</span>
			</AnalyticsLayout>,
		],
		[
			"decisionFlow",
			".ds-pagehead-title",
			<DecisionFlowLayout
				key="flow"
				header={HEADER}
				actions={<button type="button">Confirm</button>}
			>
				<span>Form</span>
			</DecisionFlowLayout>,
		],
	];

	test("a workspace set to even splits its panes into equal columns", async () => {
		const el = await render(
			<WorkspaceLayout
				even
				header={HEADER}
				primary={<WorkspacePane title="Yours">Rows</WorkspacePane>}
				secondary={<WorkspacePane title="Theirs">Rows</WorkspacePane>}
			/>,
		);
		assert.strictEqual(
			el.querySelector(".ds-panes")?.getAttribute("data-split"),
			"even",
		);
	});

	test.each(layouts)(
		"%s renders its title as the h1 and names its archetype",
		async (kind, titleSelector, node) => {
			const el = await render(node);
			const title = el.querySelector(titleSelector);
			assert.strictEqual(title?.tagName, "H1");
			assert.strictEqual(title?.textContent, HEADER.title);
			assert.strictEqual(el.querySelectorAll("h1").length, 1);
			assert.strictEqual(
				el.querySelector("[data-archetype]")?.getAttribute("data-archetype"),
				kind,
			);
		},
	);

	test("a profile with a lead row and only a main column keeps one wide column", async () => {
		const el = await render(
			<ProfileLayout
				identity={{ name: HEADER.title }}
				lead={<span id="lead">Lead</span>}
				main={<span id="main">Main</span>}
			/>,
		);
		const archetype = must(el.querySelector("[data-archetype]"));
		assert.ok(archetype.querySelector("#lead"));
		assert.ok(archetype.querySelector("#main"));
		assert.strictEqual(archetype.querySelector(".ds-split-side"), null);
	});

	test("an overview with a lead row and no figures still renders its body", async () => {
		const el = await render(
			<OverviewLayout
				header={HEADER}
				lead={<span id="lead">Lead</span>}
				main={<span id="main">Main</span>}
			/>,
		);
		assert.ok(el.querySelector("#lead"));
		assert.ok(el.querySelector("#main"));
	});

	test("a decision flow puts its actions last inside its panel", async () => {
		const el = await render(
			<DecisionFlowLayout
				header={HEADER}
				title="Offer"
				steps={{ labels: ["Terms", "Review"], current: 0 }}
				actions={<button type="button">Confirm</button>}
			>
				<span id="form">Form</span>
			</DecisionFlowLayout>,
		);
		const panel = must(el.querySelector(".ds-flow .ds-panel"));
		const actions = must(panel.querySelector(".ds-flow-actions"));
		assert.strictEqual(actions.textContent, "Confirm");
		assert.strictEqual(actions.parentElement?.lastElementChild, actions);
		const form = must(panel.querySelector("#form"));
		assert.isTrue(
			Boolean(
				form.compareDocumentPosition(actions) &
				Node.DOCUMENT_POSITION_FOLLOWING,
			),
		);
	});

	test("a decision flow without actions has no action row, and a wide one has no panel", async () => {
		const plain = await render(
			<DecisionFlowLayout header={HEADER}>
				<span>Rows</span>
			</DecisionFlowLayout>,
		);
		assert.isNull(plain.querySelector(".ds-flow-actions"));
		const wide = await render(
			<DecisionFlowLayout header={HEADER} wide>
				<span>Nav and sheet</span>
			</DecisionFlowLayout>,
		);
		assert.isNull(wide.querySelector(".ds-panel"));
		assert.isNotNull(wide.querySelector(".ds-flow-wide"));
	});

	test("a workspace sets the height of its panes and each pane body scrolls on its own", async () => {
		await loadStyles();
		const rows = Array.from({ length: 200 }, (_, i) => (
			<div key={i} style={{ height: 24 }}>
				Row {i}
			</div>
		));
		const el = await render(
			<WorkspaceLayout
				header={HEADER}
				primary={<WorkspacePane title="Pool">{rows}</WorkspacePane>}
				secondary={<WorkspacePane title="Board">{rows}</WorkspacePane>}
			/>,
		);
		const panes = must(el.querySelector<HTMLElement>(".ds-panes"));
		assert.match(panes.style.height, /100dvh/);
		const bodies = [...el.querySelectorAll<HTMLElement>(".ds-pane-body")];
		assert.strictEqual(bodies.length, 2);
		for (const body of bodies) {
			assert.strictEqual(getComputedStyle(body).overflowY, "auto");
			assert.isAbove(body.scrollHeight, body.clientHeight);
		}
		const [first, second] = bodies;
		first!.scrollTop = 120;
		assert.strictEqual(first!.scrollTop, 120);
		assert.strictEqual(second!.scrollTop, 0);
	});
});

const ITEMS = ["Ann", "Bo"] as const;

const SheetFlow = ({
	onClose,
	closeOnEscape = true,
}: {
	onClose?: () => void;
	closeOnEscape?: boolean;
}) => {
	const [open, setOpen] = useState(false);
	const [item, setItem] = useState(0);
	return (
		<>
			<button type="button" id="opener" onClick={() => setOpen(true)}>
				Open
			</button>
			<button
				type="button"
				id="next"
				onClick={() => setItem((i) => (i + 1) % ITEMS.length)}
			>
				Next
			</button>
			<SideSheet
				open={open}
				label="Player"
				onClose={() => {
					onClose?.();
					if (closeOnEscape) {
						setOpen(false);
					}
				}}
				returnFocus={() => document.querySelector<HTMLElement>("#opener")}
			>
				<p id="content">{ITEMS[item]}</p>
			</SideSheet>
		</>
	);
};

describe("SideSheet behaviour", () => {
	const sheet = () => document.querySelector<HTMLElement>("[role=dialog]");

	test("renders nothing while closed", async () => {
		await render(
			<SideSheet open={false} label="Player" onClose={() => {}}>
				x
			</SideSheet>,
		);
		assert.isNull(sheet());
	});

	test("is non-modal, takes focus when opened and leaves the page behind clickable", async () => {
		const el = await render(<SheetFlow />);
		await userEvent.click(must(el.querySelector("#opener")));
		const open = must(sheet());
		assert.strictEqual(document.activeElement, open);
		assert.isNull(document.querySelector("dialog"));
		assert.isNull(document.querySelector("[aria-modal=true]"));
		assert.isNull(document.querySelector("[class*=backdrop]"));
		assert.isNull(el.closest("[inert]"));
		await userEvent.click(must(el.querySelector("#next")));
		assert.strictEqual(sheet()?.querySelector("#content")?.textContent, "Bo");
	});

	test("Escape calls onClose and focus goes back to the returnFocus element", async () => {
		let closed = 0;
		const el = await render(<SheetFlow onClose={() => (closed += 1)} />);
		await userEvent.click(must(el.querySelector("#opener")));
		await userEvent.keyboard("[Escape]");
		assert.strictEqual(closed, 1);
		assert.isNull(sheet());
		assert.strictEqual(document.activeElement, el.querySelector("#opener"));
	});

	test("changing the children updates the content without remounting or stealing focus", async () => {
		const el = await render(<SheetFlow />);
		await userEvent.click(must(el.querySelector("#opener")));
		const before = must(sheet());
		const content = before.querySelector("#content");
		assert.strictEqual(content?.textContent, "Ann");
		const next = must(el.querySelector<HTMLElement>("#next"));
		await userEvent.click(next);
		assert.strictEqual(sheet(), before);
		assert.strictEqual(before.querySelector("#content"), content);
		assert.strictEqual(content?.textContent, "Bo");
		assert.strictEqual(document.activeElement, next);
	});
});

const Counter = () => {
	const [count, setCount] = useViewState("count", 0);
	return (
		<button type="button" onClick={() => setCount((n) => n + 1)}>
			{count}
		</button>
	);
};

describe("useViewState", () => {
	const shown = (el: HTMLElement) => el.querySelector("button")?.textContent;

	test("keeps its value across unmount and remount under one route", async () => {
		const tree = (
			<ViewStateRoute value="t89a-remount">
				<Counter />
			</ViewStateRoute>
		);
		const el = await render(tree);
		await act(() => el.querySelector("button")?.click());
		await act(() => el.querySelector("button")?.click());
		assert.strictEqual(shown(el), "2");
		await act(() => root?.render(null));
		assert.isNull(el.querySelector("button"));
		await remount(tree);
		assert.strictEqual(shown(el), "2");
	});

	test("keeps separate values under different routes", async () => {
		const at = (route: string) => (
			<ViewStateRoute value={route}>
				<Counter />
			</ViewStateRoute>
		);
		const el = await render(at("t89a-route-a"));
		await act(() => el.querySelector("button")?.click());
		await remount(at("t89a-route-b"));
		assert.strictEqual(shown(el), "0");
		await act(() => el.querySelector("button")?.click());
		await act(() => el.querySelector("button")?.click());
		await remount(at("t89a-route-a"));
		assert.strictEqual(shown(el), "1");
		await remount(at("t89a-route-b"));
		assert.strictEqual(shown(el), "2");
	});
});

describe("Button with a reason", () => {
	const tooltipOf = (button: Element | null | undefined) => {
		const id = button?.getAttribute("aria-describedby");
		return id ? document.getElementById(id) : null;
	};

	test("is aria-disabled, swallows clicks and shows its reason on hover", async () => {
		let clicks = 0;
		const el = await render(
			<Button disabled reason="Over the cap" onClick={() => (clicks += 1)}>
				Sign
			</Button>,
		);
		const button = must(el.querySelector("button"));
		assert.strictEqual(button.getAttribute("aria-disabled"), "true");
		assert.isFalse(button.disabled);
		await act(() => button.click());
		assert.strictEqual(clicks, 0);
		const tip = must(tooltipOf(button));
		assert.strictEqual(tip.textContent, "Over the cap");
		assert.isFalse(tip.classList.contains("ds-tip-on"));
		await userEvent.hover(button);
		assert.isTrue(tip.classList.contains("ds-tip-on"));
	});

	test("shows its reason on keyboard focus", async () => {
		const el = await render(
			<Button disabled reason="Over the cap">
				Sign
			</Button>,
		);
		const button = must(el.querySelector("button"));
		await userEvent.tab();
		assert.strictEqual(document.activeElement, button);
		assert.isTrue(tooltipOf(button)?.classList.contains("ds-tip-on"));
	});

	test("links to the fix when the reason has one", async () => {
		const el = await render(
			<Button
				disabled
				reason={{
					text: "Over the cap",
					fix: { href: "/cap", label: "Open the cap page" },
				}}
			>
				Sign
			</Button>,
		);
		const link = must(el.querySelector("a"));
		assert.strictEqual(link.getAttribute("href"), "/cap");
		assert.strictEqual(link.textContent, "Open the cap page");
		assert.strictEqual(
			tooltipOf(el.querySelector("button"))?.textContent,
			"Over the cap",
		);
	});

	test("busy sets aria-busy and swallows clicks", async () => {
		let clicks = 0;
		const el = await render(
			<Button busy onClick={() => (clicks += 1)}>
				Save
			</Button>,
		);
		const button = must(el.querySelector("button"));
		assert.strictEqual(button.getAttribute("aria-busy"), "true");
		await act(() => button.click());
		assert.strictEqual(clicks, 0);
	});

	test("an enabled button has neither", async () => {
		let clicks = 0;
		const el = await render(<Button onClick={() => (clicks += 1)}>Go</Button>);
		const button = must(el.querySelector("button"));
		assert.isNull(button.getAttribute("aria-disabled"));
		assert.isNull(button.getAttribute("aria-busy"));
		await userEvent.click(button);
		assert.strictEqual(clicks, 1);
	});
});

type Prospect = { id: number; name: string; grade: number };

const PROSPECTS: Prospect[] = [
	{ id: 1, name: "Ann", grade: 71 },
	{ id: 2, name: "Bo", grade: 64 },
];

const PROSPECT_COLUMNS: Column<Prospect>[] = [
	{
		key: "name",
		label: "Name",
		align: "left",
		sortable: true,
		cell: (p) => p.name,
	},
	{ key: "grade", label: "Grade", sortable: true, cell: (p) => p.grade },
];

type TableCalls = { checked: string[]; inspected: string[]; acted: string[] };

const InspectTable = ({
	calls,
	sort,
}: {
	calls: TableCalls;
	sort?: { key: string; dir: "asc" | "desc" };
}) => {
	const [open, setOpen] = useState<number>();
	return (
		<Table
			columns={PROSPECT_COLUMNS}
			rows={PROSPECTS}
			rowKey={(p) => p.id}
			sort={sort ? { ...sort, onSort: () => undefined } : undefined}
			check={{
				isChecked: () => false,
				onCheck: (p, on) => calls.checked.push(`${p.name}:${on}`),
				allChecked: false,
				onCheckAll: () => undefined,
				name: (p) => p.name,
			}}
			inspect={{
				isOpen: (p) => p.id === open,
				onInspect: (p) => {
					calls.inspected.push(p.name);
					setOpen(p.id);
				},
				name: (p) => p.name,
			}}
			rowActions={(p) => (
				<button
					type="button"
					aria-label={`Watch ${p.name}`}
					onClick={() => calls.acted.push(p.name)}
				>
					Watch
				</button>
			)}
		/>
	);
};

describe("Table with a control inside an inspectable row", () => {
	test("a click on a checkbox in a cell never inspects the row", async () => {
		const inspected: string[] = [];
		const columns: Column<Prospect>[] = [
			{
				key: "pick",
				label: "Pick",
				cell: (p) => <input type="checkbox" aria-label={`Pick ${p.name}`} />,
			},
			{ key: "name", label: "Name", cell: (p) => p.name },
		];
		const el = await render(
			<Table
				columns={columns}
				rows={PROSPECTS}
				rowKey={(p) => p.id}
				inspect={{
					isOpen: () => false,
					onInspect: (p) => inspected.push(p.name),
					name: (p) => p.name,
				}}
			/>,
		);
		await userEvent.click(must(el.querySelector("[aria-label='Pick Ann']")));
		assert.deepEqual(inspected, []);
		await userEvent.click(must(el.querySelector("tbody tr td:nth-child(2)")));
		assert.deepEqual(inspected, ["Ann"]);
	});
});

describe("Table with check, inspect and row actions", () => {
	const newCalls = (): TableCalls => ({
		checked: [],
		inspected: [],
		acted: [],
	});

	test("a checkbox click checks without inspecting", async () => {
		const calls = newCalls();
		const el = await render(<InspectTable calls={calls} />);
		await userEvent.click(must(el.querySelector("[aria-label='Select Ann']")));
		assert.deepEqual(calls, {
			checked: ["Ann:true"],
			inspected: [],
			acted: [],
		});
	});

	test("a row click inspects it and marks it with aria-current", async () => {
		const calls = newCalls();
		const el = await render(<InspectTable calls={calls} />);
		const rows = el.querySelectorAll("tbody tr");
		await userEvent.click(must(rows[1]?.querySelector("td:nth-child(2)")));
		assert.deepEqual(calls, { checked: [], inspected: ["Bo"], acted: [] });
		assert.strictEqual(rows[1]?.getAttribute("aria-current"), "true");
		assert.strictEqual(rows[0]?.getAttribute("aria-current"), "false");
	});

	test("a row action click reaches neither the check nor the inspect handler", async () => {
		const calls = newCalls();
		const el = await render(<InspectTable calls={calls} />);
		await userEvent.click(must(el.querySelector("[aria-label='Watch Ann']")));
		assert.deepEqual(calls, { checked: [], inspected: [], acted: ["Ann"] });
		assert.isNull(el.querySelector("[aria-current=true]"));
	});

	test("grade segments are narrower in a table cell than on their own", async () => {
		await loadStyles();
		const el = await render(
			<>
				<GradeSegments value={3} />
				<Table
					columns={[
						{
							key: "grade",
							label: "Grade",
							cell: () => <GradeSegments value={3} />,
						},
					]}
					rows={[1]}
					rowKey={(row) => row}
				/>
			</>,
		);
		const [free, cell] = [
			must(el.querySelector(".ds-segments > i")),
			must(el.querySelector("td .ds-segments > i")),
		];
		assert.isBelow(
			cell.getBoundingClientRect().width,
			free.getBoundingClientRect().width,
		);
		assert.strictEqual(el.querySelectorAll("td .ds-segment-on").length, 3);
	});

	test("numeric columns are right-aligned and text columns left-aligned", async () => {
		await loadStyles();
		const el = await render(<InspectTable calls={newCalls()} />);
		const cells = el.querySelectorAll("tbody tr:first-child td");
		const aligns = [...cells].map((td) => getComputedStyle(td).textAlign);
		assert.deepEqual(aligns.slice(1, 3), ["left", "right"]);
		const heads = [...el.querySelectorAll("thead th")].map(
			(th) => getComputedStyle(th).textAlign,
		);
		assert.deepEqual(heads.slice(1, 3), ["left", "right"]);
	});

	test("the sort header shows its direction", async () => {
		const el = await render(
			<InspectTable calls={newCalls()} sort={{ key: "grade", dir: "desc" }} />,
		);
		const heads = el.querySelectorAll("thead th");
		assert.isNull(heads[1]?.getAttribute("aria-sort"));
		assert.strictEqual(heads[2]?.getAttribute("aria-sort"), "descending");
		await remount(
			<InspectTable calls={newCalls()} sort={{ key: "grade", dir: "asc" }} />,
		);
		assert.strictEqual(
			el.querySelectorAll("thead th")[2]?.getAttribute("aria-sort"),
			"ascending",
		);
	});
});

const WIDE_COLUMNS: Column<Prospect>[] = [
	{ key: "name", label: "Name", align: "left", cell: (p) => p.name },
	{ key: "grade", label: "Grade", cell: (p) => p.grade },
	{ key: "id", label: "Number", cell: (p) => p.id },
];

const COLUMNS_KEY = "fne:columns:t89a";

const ChoiceTable = () => {
	const choice = useColumnChoice(WIDE_COLUMNS, { name: "t89a" });
	return (
		<>
			{choice.control}
			<Table columns={choice.columns} rows={PROSPECTS} rowKey={(p) => p.id} />
		</>
	);
};

describe("useColumnChoice", () => {
	const heads = (el: HTMLElement) =>
		[...el.querySelectorAll("thead th")].map((th) => th.textContent);
	const box = (label: string) =>
		must(
			[...document.querySelectorAll<HTMLInputElement>(".ds-check input")].find(
				(input) => input.parentElement?.textContent === label,
			),
		);

	afterEach(() => localStorage.removeItem(COLUMNS_KEY));

	test("hiding a column removes it and the first column cannot be hidden", async () => {
		localStorage.removeItem(COLUMNS_KEY);
		const el = await render(<ChoiceTable />);
		assert.deepEqual(heads(el), ["Name", "Grade", "Number"]);
		await userEvent.click(must(el.querySelector("button")));
		assert.isTrue(box("Name").disabled);
		assert.isTrue(box("Name").checked);
		await userEvent.click(box("Grade"));
		assert.deepEqual(heads(el), ["Name", "Number"]);
		assert.isFalse(box("Grade").checked);
	});

	test("the choice survives a remount through localStorage", async () => {
		localStorage.removeItem(COLUMNS_KEY);
		const el = await render(<ChoiceTable />);
		await userEvent.click(must(el.querySelector("button")));
		await userEvent.click(box("Number"));
		assert.deepEqual(heads(el), ["Name", "Grade"]);
		assert.strictEqual(localStorage.getItem(COLUMNS_KEY), '["id"]');
		await act(() => root?.render(null));
		await remount(<ChoiceTable />);
		assert.deepEqual(heads(el), ["Name", "Grade"]);
	});

	test("ignores a saved value that is not a list of column keys", async () => {
		localStorage.setItem(COLUMNS_KEY, '{"grade":true}');
		const el = await render(<ChoiceTable />);
		assert.deepEqual(heads(el), ["Name", "Grade", "Number"]);
	});
});

describe("Metric", () => {
	test("a note sits under the value as one more line of context", async () => {
		const el = await render(
			<Metric label="Payroll" value="$264M" note="88% of the cap" />,
		);
		assert.strictEqual(
			el.querySelector(".ds-metric-rank")?.textContent,
			"88% of the cap",
		);
	});

	const metric = (
		average: { diff: number; text: string; higherIsBetter: boolean },
		rank = { rank: 8, count: 32, group: "teams" },
	) => <Metric label="Points" value="27.1" rank={rank} average={average} />;

	test("names the rank among its peers", async () => {
		const el = await render(
			metric({ diff: 1, text: "+1.0", higherIsBetter: true }),
		);
		assert.strictEqual(
			el.querySelector(".ds-metric-rank")?.textContent,
			"8th of 32 teams",
		);
	});

	test("a positive difference on a higher-is-better measure is the better tone", async () => {
		const el = await render(
			metric({ diff: 3.2, text: "+3.2", higherIsBetter: true }),
		);
		const line = must(el.querySelector(".ds-metric-avg > span"));
		assert.isTrue(line.classList.contains("ds-better"));
		assert.strictEqual(line.textContent, "+3.2 vs. league average");
	});

	test("a negative difference on a higher-is-better measure is the worse tone", async () => {
		const el = await render(
			metric({ diff: -3.2, text: "−3.2", higherIsBetter: true }),
		);
		const line = must(el.querySelector(".ds-metric-avg > span"));
		assert.isTrue(line.classList.contains("ds-worse"));
		assert.isFalse(line.classList.contains("ds-better"));
	});

	test("a negative difference on a lower-is-better measure is the better tone", async () => {
		const el = await render(
			metric({ diff: -1.5, text: "−1.5", higherIsBetter: false }),
		);
		assert.isTrue(
			must(el.querySelector(".ds-metric-avg > span")).classList.contains(
				"ds-better",
			),
		);
	});

	test("no difference reads as level with the league average", async () => {
		const el = await render(
			metric({ diff: 0, text: "0.0", higherIsBetter: true }),
		);
		const line = must(el.querySelector(".ds-metric-avg > span"));
		assert.strictEqual(line.textContent, "Level with the league average");
		assert.isFalse(line.classList.contains("ds-better"));
		assert.isFalse(line.classList.contains("ds-worse"));
	});
});

describe("UndoToast", () => {
	type Outcome = (worked: boolean) => void;

	const setup = async (onUndo: () => Promise<boolean>) => {
		const el = await render(
			<UndoToast action="add to board" onUndo={onUndo}>
				Added Ann to the board
			</UndoToast>,
		);
		return { el, button: must(el.querySelector("button")) };
	};

	test("Undo runs onUndo, shows busy, then the undone text with the action capitalised", async () => {
		let settle: Outcome = () => undefined;
		let calls = 0;
		const { el, button } = await setup(() => {
			calls += 1;
			return new Promise<boolean>((resolve) => {
				settle = resolve;
			});
		});
		assert.include(el.textContent, "Added Ann to the board");
		await act(() => button.click());
		assert.strictEqual(calls, 1);
		assert.strictEqual(
			el.querySelector("button")?.getAttribute("aria-busy"),
			"true",
		);
		await act(() => {
			settle(true);
			return Promise.resolve();
		});
		assert.strictEqual(el.textContent, "Add to board undone");
		assert.isNull(el.querySelector("button"));
	});

	test("a reversal that resolves false shows the failed text", async () => {
		const { el, button } = await setup(() => Promise.resolve(false));
		await act(() => {
			button.click();
			return Promise.resolve();
		});
		assert.strictEqual(el.textContent, "Could not undo add to board");
	});

	test("a reversal that rejects shows the failed text", async () => {
		const { el, button } = await setup(() => Promise.reject(new Error("down")));
		await act(() => {
			button.click();
			return Promise.resolve();
		});
		assert.strictEqual(el.textContent, "Could not undo add to board");
	});
});

describe("range estimate", () => {
	const bandOf = (el: HTMLElement) => {
		const band = must(el.querySelector<HTMLElement>(".ds-range > i"));
		const left = Number.parseFloat(band.style.left);
		return { left, right: left + Number.parseFloat(band.style.width) };
	};

	test("RangeEstimate shows confidence, the likely value, the label and the rounded range", async () => {
		const el = await render(
			<RangeEstimate
				range={[62, 71]}
				likely={66}
				step={5}
				domain={[40, 100]}
				ticks={[40, 70, 100]}
				rangeLabel="Estimated range"
				confidence="Moderate confidence"
			/>,
		);
		assert.strictEqual(
			el.querySelector(".ds-estimate-confidence")?.textContent,
			"Moderate confidence",
		);
		assert.strictEqual(
			el.querySelector(".ds-estimate-likely")?.textContent,
			"66",
		);
		assert.strictEqual(
			el.querySelector(".ds-estimate-foot > span")?.textContent,
			"Estimated range",
		);
		assert.strictEqual(
			el.querySelector(".ds-estimate-foot strong")?.textContent,
			"60–75",
		);
		assert.strictEqual(
			el.querySelector(".ds-range")?.getAttribute("aria-label"),
			"60–75",
		);
	});

	test("the likely marker sits inside the band", async () => {
		const el = await render(
			<RangeBar range={[62, 71]} likely={66} step={5} domain={[40, 100]} />,
		);
		const { left, right } = bandOf(el);
		const marker = Number.parseFloat(
			must(el.querySelector<HTMLElement>(".ds-range-likely")).style.left,
		);
		assert.isAtLeast(marker, left);
		assert.isAtMost(marker, right);
		assert.isAbove(left, 0);
	});

	test("RangeBar draws no likely marker unless given one", async () => {
		const el = await render(<RangeBar range={[62, 71]} step={5} />);
		assert.isNull(el.querySelector(".ds-range-likely"));
	});
});

const PagedList = () => {
	const items = Array.from({ length: 53 }, (_, i) => i);
	const { shown, pager } = usePages(items, 25, "", "t89a");
	return (
		<ViewStateRoute value="t89a-pager">
			<span id="count">{shown.length}</span>
			{pager}
		</ViewStateRoute>
	);
};

describe("pager", () => {
	const tooltipOf = (button: Element | null | undefined) => {
		const id = button?.getAttribute("aria-describedby");
		return id ? document.getElementById(id) : null;
	};

	test("shows the range and disables its edge buttons with a reason", async () => {
		const el = await render(
			<ViewStateRoute value="t89a-pager-run">
				<PagedList />
			</ViewStateRoute>,
		);
		const nav = must(el.querySelector(".ds-pager"));
		assert.include(nav.textContent, "1–25 of 53");
		const previous = must(nav.querySelector("[aria-label=Previous]"));
		const next = must(nav.querySelector("[aria-label=Next]"));
		assert.strictEqual(previous.getAttribute("aria-disabled"), "true");
		assert.isNull(next.getAttribute("aria-disabled"));
		assert.strictEqual(
			tooltipOf(previous)?.textContent,
			"Already on the first page",
		);
		await act(() =>
			next.dispatchEvent(new MouseEvent("click", { bubbles: true })),
		);
		assert.include(nav.textContent, "26–50 of 53");
		await userEvent.click(must(nav.querySelector("[aria-label=Next]")));
		assert.include(nav.textContent, "51–53 of 53");
		assert.strictEqual(
			nav.querySelector("[aria-label=Next]")?.getAttribute("aria-disabled"),
			"true",
		);
		assert.strictEqual(
			tooltipOf(nav.querySelector("[aria-label=Next]"))?.textContent,
			"Already on the last page",
		);
		assert.strictEqual(el.querySelector("#count")?.textContent, "3");
	});
});
