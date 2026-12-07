import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, assert, describe, test, vi } from "vitest";
import {
	ActionLink,
	ActionRow,
	DropSlot,
	GroupBand,
	PickColumn,
	RankShift,
	RoomCell,
	RoomHead,
	RoomRow,
	TaskCheck,
	TaskRemove,
	Workspace,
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

const table = (rows: ReactNode, head: ReactNode) => (
	<table className="ds-table">
		{head}
		<tbody>{rows}</tbody>
	</table>
);

describe("room table pieces", () => {
	test("RoomHead marks handle and pick columns and aligns the rest", async () => {
		const el = await render(
			table(
				null,
				<RoomHead
					columns={[
						{ key: "order", kind: "handle", label: "Order" },
						{ key: "pick", kind: "pick", label: "Pick" },
						{ key: "name", align: "left", label: "Prospect" },
						{ key: "rank", label: "Rank" },
					]}
				/>,
			),
		);
		const cells = [...el.querySelectorAll("th")].map((th) => th.className);
		assert.deepStrictEqual(cells, ["ds-handle", "ds-pick-col", "ds-left", ""]);
	});

	test("RoomRow strikes a row and opens an inspectable one on a click or Enter, but not from its controls", async () => {
		const opened: string[] = [];
		const el = await render(
			table(
				<>
					<RoomRow
						struck
						inspect={{ open: true, onOpen: () => opened.push("a") }}
					>
						<RoomCell>
							A<button type="button">Menu</button>
						</RoomCell>
					</RoomRow>
					<RoomRow inspect={{ open: false, onOpen: () => opened.push("b") }}>
						<RoomCell>B</RoomCell>
					</RoomRow>
				</>,
				null,
			),
		);
		const [first, second] = [...el.querySelectorAll("tr")];
		assert.isTrue(first?.classList.contains("ds-row-struck"));
		assert.isTrue(first?.classList.contains("ds-inspected"));
		assert.strictEqual(first?.getAttribute("aria-current"), "true");
		assert.strictEqual(second?.getAttribute("tabindex"), "0");
		await act(() => el.querySelector("button")?.click());
		assert.deepStrictEqual(opened, []);
		await act(() => second?.click());
		assert.deepStrictEqual(opened, ["b"]);
		await act(() =>
			second?.dispatchEvent(
				new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
			),
		);
		assert.deepStrictEqual(opened, ["b", "b"]);
	});

	test("the arrows move between inspectable rows, and the open row takes the sheet with it", async () => {
		const opened: string[] = [];
		const el = await render(
			table(
				<>
					<RoomRow inspect={{ open: true, onOpen: () => opened.push("a") }}>
						<RoomCell>A</RoomCell>
					</RoomRow>
					<RoomRow inspect={{ open: false, onOpen: () => opened.push("b") }}>
						<RoomCell>B</RoomCell>
					</RoomRow>
				</>,
				null,
			),
		);
		const [first, second] = [...el.querySelectorAll("tr")];
		first?.focus();
		await act(() =>
			first?.dispatchEvent(
				new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
			),
		);
		assert.strictEqual(document.activeElement, second);
		assert.deepStrictEqual(opened, ["b"]);
		await act(() =>
			second?.dispatchEvent(
				new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
			),
		);
		assert.strictEqual(document.activeElement, first);
		assert.deepStrictEqual(opened, ["b"]);
	});

	test("RoomRow carries its state as classes and RoomCell its alignment", async () => {
		const el = await render(
			table(
				<RoomRow faded grab dragging>
					<RoomCell align="left">Name</RoomCell>
				</RoomRow>,
				null,
			),
		);
		const row = el.querySelector("tr");
		assert.isTrue(row?.classList.contains("ds-row-faded"));
		assert.isTrue(row?.classList.contains("ds-row-grab"));
		assert.isTrue(row?.classList.contains("ds-dragging"));
		assert.isFalse(row?.classList.contains("ds-row-lifted"));
		assert.isTrue(el.querySelector("td")?.classList.contains("ds-left"));
	});

	test("GroupBand spans the table and tints while a row is over it", async () => {
		const el = await render(
			table(
				<GroupBand over mix="75%" span={6}>
					Tier 1
				</GroupBand>,
				null,
			),
		);
		const row = el.querySelector("tr");
		assert.isTrue(row?.classList.contains("ds-group-band-over"));
		assert.strictEqual(row?.style.getPropertyValue("--ds-mix"), "75%");
		assert.strictEqual(el.querySelector("td")?.getAttribute("colspan"), "6");
	});

	test("DropSlot shows its message and highlights on over", async () => {
		const el = await render(
			table(
				<DropSlot over={false} span={3}>
					Drop here
				</DropSlot>,
				null,
			),
		);
		const slot = el.querySelector(".ds-drop-slot");
		assert.strictEqual(slot?.textContent, "Drop here");
		assert.isFalse(slot?.classList.contains("ds-drop-slot-over"));
	});

	test("RankShift signs the gap and colors it by direction", async () => {
		const el = await render(
			<>
				<RankShift rank={12} shift={4} />
				<RankShift rank={9} shift={-3} />
				<RankShift rank={5} shift={undefined} />
			</>,
		);
		const marks = [...el.querySelectorAll(".ds-rank-shift-mark")];
		assert.deepStrictEqual(
			marks.map((mark) => mark.textContent),
			["+4", "−3"],
		);
		assert.isTrue(marks[0]?.classList.contains("ds-rank-shift-up"));
		assert.isTrue(marks[1]?.classList.contains("ds-rank-shift-down"));
	});

	test("Workspace gives the wide side more room only when asked", async () => {
		const el = await render(
			<>
				<Workspace>A</Workspace>
				<Workspace wide>B</Workspace>
			</>,
		);
		const spaces = [...el.querySelectorAll(".ds-workspace")];
		assert.isFalse(spaces[0]?.classList.contains("ds-workspace-wide"));
		assert.isTrue(spaces[1]?.classList.contains("ds-workspace-wide"));
	});

	test("PickColumn shows the round, the pick and, for a traded pick, where it came from", async () => {
		const el = await render(
			<ol>
				<PickColumn
					mix="50%"
					round="Round 2"
					number="2.14"
					status="Projected"
					from="From DAL"
				/>
				<PickColumn mix="100%" round="Round 1" number="1.3" status="Set" />
			</ol>,
		);
		const columns = [...el.querySelectorAll("li")];
		assert.strictEqual(
			columns[0]?.querySelector(".ds-pick-from")?.textContent,
			"From DAL",
		);
		assert.isNull(columns[1]?.querySelector(".ds-pick-from"));
	});
});

describe("desk rows", () => {
	test("an urgent ActionRow leads with a button and a quiet one with a link", async () => {
		const el = await render(
			<ul>
				<ActionRow
					urgent
					icon="!"
					title="Roster over the limit"
					detail="Cut 2 players"
					action={
						<ActionLink urgent href="/l/1/roster">
							Open roster
						</ActionLink>
					}
				/>
				<ActionRow
					urgent={false}
					icon="i"
					title="Contracts"
					detail="3 expire"
					action={
						<ActionLink urgent={false} href="/l/1/finances">
							Open finances
						</ActionLink>
					}
				/>
			</ul>,
		);
		const [urgent, quiet] = [...el.querySelectorAll("li")];
		assert.isTrue(urgent?.classList.contains("ds-action-row-urgent"));
		assert.isNotNull(urgent?.querySelector("a.ds-btn-primary"));
		assert.isNull(quiet?.querySelector("a.ds-btn"));
		assert.isNotNull(quiet?.querySelector("a.ds-link"));
	});

	test("TaskCheck reports the new state and strikes a finished task", async () => {
		const onChange = vi.fn();
		const el = await render(
			<>
				<TaskCheck checked={false} disabled={false} onChange={onChange}>
					Call the agent
				</TaskCheck>
				<TaskCheck checked disabled={false} onChange={onChange}>
					Review the board
				</TaskCheck>
			</>,
		);
		const [open, done] = [...el.querySelectorAll("label")];
		await act(() => open?.querySelector("input")?.click());
		assert.deepStrictEqual(onChange.mock.calls, [[true]]);
		assert.isFalse(
			open?.querySelector("span")?.classList.contains("ds-task-done"),
		);
		assert.isTrue(
			done?.querySelector("span")?.classList.contains("ds-task-done"),
		);
	});

	test("TaskRemove names what it removes and does nothing while busy", async () => {
		const onClick = vi.fn();
		const el = await render(
			<TaskRemove label="Delete Call the agent" disabled onClick={onClick} />,
		);
		const button = el.querySelector("button");
		assert.strictEqual(
			button?.getAttribute("aria-label"),
			"Delete Call the agent",
		);
		await act(() => button?.click());
		assert.strictEqual(onClick.mock.calls.length, 0);
	});
});
