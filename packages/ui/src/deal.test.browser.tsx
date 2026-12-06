import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, assert, describe, test, vi } from "vitest";
import {
	BarFigure,
	CellCheckbox,
	ChangeLine,
	DealBar,
	DealHalf,
	DealHalves,
	DealHead,
	DealSection,
	IconButton,
	OpenName,
	PersonLine,
	SheetCard,
	SheetCardActions,
	SheetCardHead,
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

describe("deal layout", () => {
	test("two halves share one surface, each with its head above its list", async () => {
		const el = await render(
			<DealHalves>
				<DealHalf
					head={<DealHead media="A" title="A receive" sub="2 players" />}
				>
					<p>first list</p>
				</DealHalf>
				<DealHalf head={<DealHead media="B" title="B receive" />}>
					<p>second list</p>
				</DealHalf>
			</DealHalves>,
		);
		const halves = [...el.querySelectorAll(".ds-deal-side")];
		assert.strictEqual(halves.length, 2);
		assert.deepStrictEqual(
			halves.map((half) => half.querySelector("h3")?.textContent),
			["A receive", "B receive"],
		);
		assert.strictEqual(
			halves[0]?.querySelector("p")?.textContent,
			"first list",
		);
		assert.strictEqual(el.querySelectorAll(".ds-sub").length, 1);
	});

	test("a section and a bar keep their parts in order", async () => {
		const el = await render(
			<>
				<DealSection title="Cap">table</DealSection>
				<DealBar
					verdict="Ready"
					actions={<button type="button">Propose</button>}
					extra={<span>More</span>}
				/>
			</>,
		);
		assert.strictEqual(el.querySelector("h3")?.textContent, "Cap");
		const bar = el.querySelector(".ds-deal-bar");
		assert.deepStrictEqual(
			[...(bar?.children ?? [])].map((child) => child.textContent),
			["Ready", "Propose", "More"],
		);
	});

	test("a bar figure names its value and takes the tone's class", async () => {
		const el = await render(
			<>
				<BarFigure bar={<i />} value="-$1.2M" tone="worse" />
				<ChangeLine label="QB" bar={<i />} value="+1" />
				<PersonLine media={<i />} top>
					Accepted
				</PersonLine>
			</>,
		);
		assert.ok(el.querySelector(".ds-bar-figure-value.ds-worse"));
		assert.strictEqual(
			el.querySelector(".ds-change-line")?.textContent,
			"QB+1",
		);
		assert.ok(el.querySelector(".ds-person-line-top"));
	});
});

describe("cell controls", () => {
	test("a cell checkbox is named for screen readers and ignores clicks when disabled", async () => {
		const onChange = vi.fn();
		const el = await render(
			<>
				<CellCheckbox label="Add Ann" checked={false} onChange={onChange} />
				<CellCheckbox
					label="Add Bob"
					checked={false}
					disabled
					onChange={onChange}
				/>
			</>,
		);
		const [ann, bob] = [...el.querySelectorAll("input")];
		assert.strictEqual(ann?.getAttribute("aria-label"), "Add Ann");
		await act(() => ann?.click());
		await act(() => bob?.click());
		assert.deepStrictEqual(onChange.mock.calls, [[true]]);
	});

	test("an icon button and a name button call their handler, and the icon button reports pressed", async () => {
		const remove = vi.fn();
		const open = vi.fn();
		const el = await render(
			<>
				<IconButton icon="close" label="Remove Ann" pressed onClick={remove} />
				<OpenName onClick={open}>Ann</OpenName>
			</>,
		);
		const [icon, name] = [...el.querySelectorAll("button")];
		assert.strictEqual(icon?.getAttribute("aria-pressed"), "true");
		assert.strictEqual(icon?.title, "Remove Ann");
		await act(() => icon?.click());
		await act(() => name?.click());
		assert.strictEqual(remove.mock.calls.length, 1);
		assert.strictEqual(open.mock.calls.length, 1);
	});
});

describe("sheet card", () => {
	test("the head shows the name, the line under it and the alert in order", async () => {
		const el = await render(
			<SheetCard>
				<SheetCardHead
					face="F"
					title="Ann Lee"
					sub="Team"
					alert="Out 3 games"
				/>
				<SheetCardActions>
					<button type="button">Add</button>
				</SheetCardActions>
			</SheetCard>,
		);
		const id = el.querySelector(".ds-scard-id");
		assert.deepStrictEqual(
			[...(id?.children ?? [])].map((child) => child.textContent),
			["Ann Lee", "Team", "Out 3 games"],
		);
		assert.ok(el.querySelector(".ds-scard-alert.ds-loss"));
	});
});
