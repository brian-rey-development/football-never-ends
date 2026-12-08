import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, assert, describe, test } from "vitest";
import {
	DownList,
	DownRow,
	DriveHistory,
	DriveRow,
	FeedGroup,
	FeedGroupHead,
	FeedList,
	FeedLivePlay,
	FeedPlay,
	FieldFrame,
	FieldLogo,
	FrontList,
	GroupingList,
	GroupingRow,
	LaneMap,
	LastPlayCard,
	LastPlayText,
	MatchFrame,
	MatchInfo,
	MatchKey,
	MatchModule,
	MatchNone,
	MatchTerm,
	ModuleHead,
	MomentMark,
	PeriodMark,
	PlayDelta,
	PlaySplitBar,
	ScoringList,
	ScoringRow,
	SwingCallout,
	TeamInk,
	ToneKey,
	ToneKeyInline,
	WinCurve,
	YardTracker,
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

const COLORS = [["#002244"], ["#97233f"]] as const;

describe("match center parts", () => {
	test("MatchFrame sets both team inks and marks an embedded frame", async () => {
		const el = await render(
			<MatchFrame colors={COLORS} embedded>
				x
			</MatchFrame>,
		);
		const frame = el.querySelector<HTMLElement>(".mc");
		assert.isTrue(frame?.classList.contains("mc-embedded"));
		assert.notStrictEqual(frame?.style.getPropertyValue("--mc-t0-light"), "");
		assert.notStrictEqual(frame?.style.getPropertyValue("--mc-t1-light"), "");
	});

	test("TeamInk takes a side or the module's ink, bold when strong", async () => {
		const el = await render(
			<MatchModule side={1}>
				<TeamInk side={0} strong>
					SEA
				</TeamInk>
				<TeamInk>ARI</TeamInk>
			</MatchModule>,
		);
		assert.isTrue(el.querySelector(".mc-mod")?.classList.contains("t1"));
		const inks = [...el.querySelectorAll(".mc-team-ink")];
		assert.deepStrictEqual(
			inks.map((ink) => [ink.tagName, ink.className]),
			[
				["B", "t0 mc-team-ink"],
				["SPAN", "mc-team-ink"],
			],
		);
	});

	test("ModuleHead puts the heading and its key on one line", async () => {
		const el = await render(
			<ModuleHead title="Play selection">
				<ToneKey items={[{ tone: "pass", label: "Pass" }]} />
			</ModuleHead>,
		);
		const head = el.querySelector(".mc-mod-head");
		assert.strictEqual(
			head?.querySelector("h3.mc-h3")?.textContent,
			"Play selection",
		);
		assert.isTrue(head?.querySelector(".ds-key i")?.classList.contains("pass"));
	});

	test("ToneKey and MatchKey close a chart with a titled key", async () => {
		const el = await render(
			<>
				<ToneKey
					below
					title="Yards per carry"
					items={[{ tone: "good", label: 5 }]}
				/>
				<MatchKey>key</MatchKey>
			</>,
		);
		const keys = [...el.querySelectorAll(".ds-key.mc-legend")];
		assert.strictEqual(keys.length, 2);
		assert.strictEqual(
			el.querySelector(".mc-legend-title")?.textContent,
			"Yards per carry",
		);
		assert.strictEqual(
			el.querySelector(".mc-tone.good")?.parentElement?.textContent,
			"5",
		);
	});

	test("MatchNone reads as a muted line", async () => {
		const el = await render(<MatchNone>No scoring plays yet</MatchNone>);
		const line = el.querySelector("p.mc-none");
		assert.isTrue(line?.classList.contains("ds-muted"));
	});
});

const classesOf = (el: Element | null | undefined) =>
	[...(el?.classList ?? [])].join(" ");

describe("match center hints", () => {
	test("MatchTerm shows its tip on focus and names it for screen readers", async () => {
		const el = await render(<MatchTerm tip="Expected points">EPA</MatchTerm>);
		const button = el.querySelector("button");
		const tip = el.querySelector("[role=tooltip]");
		assert.strictEqual(classesOf(tip), "mc-tip");
		assert.strictEqual(button?.getAttribute("aria-describedby"), tip?.id);
		await act(() => button?.focus());
		assert.strictEqual(classesOf(tip), "mc-tip on");
		await act(() => button?.blur());
		assert.strictEqual(classesOf(tip), "mc-tip");
	});

	test("MatchInfo is a round mark named by its ariaLabel", async () => {
		const el = await render(
			<MatchInfo tip="Fronts" ariaLabel="About fronts" />,
		);
		assert.strictEqual(
			el.querySelector("button")?.getAttribute("aria-label"),
			"About fronts",
		);
		assert.strictEqual(el.querySelectorAll(".mc-info svg circle").length, 1);
	});
});

describe("match center last play and scoring", () => {
	test("LastPlayCard takes a side, and PlayDelta tones its value", async () => {
		const el = await render(
			<>
				<LastPlayCard side={1}>
					<LastPlayText
						heading="Pass, Q1"
						team="ARI"
						title="Complete"
						more="3rd"
					/>
					<PlayDelta label="EPA" value="+0.4" tone="win" />
					<PlayDelta label="Win" value="0.0" />
				</LastPlayCard>
				<LastPlayCard>none</LastPlayCard>
			</>,
		);
		const [card, empty] = [...el.querySelectorAll(".mc-last")];
		assert.strictEqual(classesOf(card), "mc-last t1");
		assert.strictEqual(classesOf(empty), "mc-last");
		assert.strictEqual(
			card?.querySelector(".what .mc-team-ink")?.textContent,
			"ARI",
		);
		const values = [...el.querySelectorAll(".mc-delta b")];
		assert.deepStrictEqual(values.map(classesOf), ["ds-win", ""]);
	});

	test("ScoringList lists rows or says nothing has scored", async () => {
		const el = await render(
			<>
				<ScoringList title="Scoring">
					<ScoringRow
						side={0}
						period="Q1"
						logo="/sea.png"
						title="Touchdown"
						extra="Kick good"
						away={0}
						home={7}
					/>
					<ScoringRow
						side={1}
						period="Q2"
						title="Field goal"
						away={3}
						home={7}
					/>
				</ScoringList>
				<ScoringList title="Scoring" empty="No scoring plays yet" />
			</>,
		);
		const [full, none] = [...el.querySelectorAll("section.mc-scoring")];
		assert.strictEqual(full?.querySelectorAll("ol > li").length, 2);
		assert.strictEqual(
			full?.querySelector("li.t0 img")?.getAttribute("src"),
			"/sea.png",
		);
		assert.strictEqual(
			full?.querySelector("li.t0 .what small")?.textContent,
			"Kick good",
		);
		assert.deepStrictEqual(
			[...(full?.querySelectorAll("li.t0 .score b") ?? [])].map(classesOf),
			["", "mc-team-ink"],
		);
		assert.deepStrictEqual(
			[...(full?.querySelectorAll("li.t1 .score b") ?? [])].map(classesOf),
			["mc-team-ink", ""],
		);
		assert.strictEqual(none?.querySelector("ol"), null);
		assert.strictEqual(classesOf(none?.querySelector("p")), "ds-muted mc-none");
	});
});

describe("match center trackers", () => {
	test("YardTracker places ticks, drive, first down and ball in percent", async () => {
		const el = await render(
			<YardTracker
				ticks={[
					{ at: 25, label: 10 },
					{ at: 50, label: 50, mid: true },
				]}
				drive={{ side: 0, left: 20, width: 30 }}
				firstDown={60}
				ball={{ side: 0, at: 50 }}
			/>,
		);
		const bar = el.querySelector(".mc-trk > .bar");
		assert.strictEqual(
			el.querySelector(".mc-trk")?.getAttribute("aria-hidden"),
			"true",
		);
		assert.strictEqual(bar?.querySelectorAll(".ez").length, 2);
		assert.strictEqual(classesOf(bar?.querySelector("s.mid")), "mid");
		assert.strictEqual(
			bar?.querySelector<HTMLElement>("u.drive.t0")?.style.width,
			"30%",
		);
		assert.strictEqual(
			bar?.querySelector<HTMLElement>("b.fd")?.style.left,
			"60%",
		);
		assert.strictEqual(
			bar?.querySelector<HTMLElement>("i.ball.t0")?.style.left,
			"50%",
		);
		assert.deepStrictEqual(
			[...el.querySelectorAll(".nums span")].map((n) => n.textContent),
			["10", "50"],
		);
	});

	test("YardTracker leaves the first down line and the drive out when absent", async () => {
		const el = await render(
			<YardTracker ticks={[]} ball={{ side: 1, at: 10 }} />,
		);
		assert.strictEqual(el.querySelector("b.fd"), null);
		assert.strictEqual(el.querySelector("u.drive"), null);
		assert.strictEqual(classesOf(el.querySelector("i.ball")), "ball t1");
	});

	test("DriveHistory frames rows between an axis and a key", async () => {
		const bar = { left: 10, width: 40, back: false, start: 10 };
		const el = await render(
			<DriveHistory
				ticks={[{ at: 0, label: "Own" }]}
				teams={[
					{ side: 1, label: "Arizona" },
					{ side: 0, label: "Seattle" },
				]}
				startLabel="Start"
			>
				<DriveRow
					side={0}
					live
					touchdown
					title="Q1"
					team="SEA"
					plays="5 plays"
					bar={bar}
					result="TD"
				/>
				<DriveRow
					side={1}
					live={false}
					touchdown={false}
					title="Q2"
					team="ARI"
					plays="3 plays"
					bar={{ ...bar, back: true }}
					result="Punt"
				/>
			</DriveHistory>,
		);
		const rows = [...el.querySelectorAll(".mc-dh-row:not(.axis)")];
		assert.deepStrictEqual(rows.map(classesOf), [
			"mc-dh-row t0 live td",
			"mc-dh-row t1",
		]);
		assert.strictEqual(rows[0]?.getAttribute("title"), "Q1");
		assert.strictEqual(el.querySelectorAll(".mc-track u").length, 6);
		assert.strictEqual(
			classesOf(el.querySelector(".mc-track u:nth-child(2)")),
			"mid",
		);
		assert.strictEqual(
			classesOf(rows[1]?.querySelector(".mc-track i")),
			"back",
		);
		assert.deepStrictEqual(
			[...el.querySelectorAll(".mc-dh-key > span")].map(classesOf),
			["t1", "t0", "start"],
		);
	});
});

describe("match center feed", () => {
	test("FeedGroup opens when live, and its head toned by result", async () => {
		const el = await render(
			<FeedList>
				<FeedGroup
					side={0}
					live
					head={
						<FeedGroupHead
							team="SEA"
							drive=" · Drive 2"
							meta="Q1"
							result="Touchdown"
							resultTone="team"
						/>
					}
				>
					<FeedLivePlay
						side={0}
						clock="9:12"
						title="Lining up"
						situation="1st"
					/>
					<FeedPlay
						side={0}
						level="score"
						clock="9:30"
						icon={<i />}
						title="Touchdown"
						context="Rush"
						score="ARI 0 · 7 SEA"
						yards="+5"
					/>
					<FeedPlay
						side={0}
						level="routine"
						clock="9:50"
						icon={<i />}
						title="Run"
						context="2nd"
						yards="+2"
					/>
				</FeedGroup>
				<FeedGroup
					side={1}
					live={false}
					head={
						<FeedGroupHead
							team="ARI"
							drive=""
							meta=""
							result="Fumble"
							resultTone="loss"
						/>
					}
				>
					x
				</FeedGroup>
			</FeedList>,
		);
		const [live, past] = [...el.querySelectorAll("details")];
		assert.strictEqual(classesOf(live), "mc-group t0 live");
		assert.isTrue(live?.open);
		assert.strictEqual(classesOf(past), "mc-group t1");
		assert.isFalse(past?.open);
		assert.strictEqual(
			classesOf(live?.querySelector(".res")),
			"res mc-team-ink",
		);
		assert.strictEqual(classesOf(past?.querySelector(".res")), "res ds-loss");
		assert.strictEqual(classesOf(live?.querySelector("b")), "mc-team-ink");
		assert.deepStrictEqual(
			[...(live?.querySelectorAll("ol > li") ?? [])].map(classesOf),
			["mc-play live t0", "mc-play score t0", "mc-play routine t0"],
		);
		assert.strictEqual(live?.querySelectorAll("p.sc").length, 1);
		assert.strictEqual(live?.querySelectorAll(".mc-live-dot").length, 1);
	});
});

const inSvg = (node: ReactNode) => <svg>{node}</svg>;

describe("match center win chart", () => {
	test("WinCurve draws the area under the line with the axes below", async () => {
		const el = await render(
			inSvg(
				<WinCurve side={1} axes={<g id="axes" />} area="M0,0Z" line="M0,0">
					<g id="over" />
				</WinCurve>,
			),
		);
		const curve = el.querySelector("g.mc-wp");
		assert.strictEqual(classesOf(curve), "mc-wp t1");
		assert.deepStrictEqual(
			[...(curve?.children ?? [])].map((c) => c.id || classesOf(c)),
			["axes", "area", "line", "over"],
		);
	});

	test("PeriodMark draws a hairline only when it has a start", async () => {
		const el = await render(
			inSvg(
				<>
					<PeriodMark labelX={10} labelY={20} height={100}>
						Q1
					</PeriodMark>
					<PeriodMark startX={50} labelX={60} labelY={20} height={100}>
						Q2
					</PeriodMark>
				</>,
			),
		);
		assert.strictEqual(el.querySelectorAll("line.ds-gridline").length, 1);
		assert.deepStrictEqual(
			[...el.querySelectorAll("text.ds-tick")].map((t) => t.textContent),
			["Q1", "Q2"],
		);
	});

	test("MomentMark ties a moved label to its dot with a leader", async () => {
		const label = { x: 5, baseline: 9, anchor: "end", leader: [1, 8] } as const;
		const el = await render(
			inSvg(
				<>
					<MomentMark side={0} x={4} y={6} radius={5.5} label={label}>
						Touchdown
					</MomentMark>
					<MomentMark side={1} x={4} y={6} radius={5.5}>
						Hidden
					</MomentMark>
				</>,
			),
		);
		const [first, second] = [...el.querySelectorAll("g.moment")];
		assert.strictEqual(classesOf(first), "moment t0");
		assert.strictEqual(
			first?.querySelector("line.leader")?.getAttribute("y1"),
			"1",
		);
		assert.strictEqual(
			first?.querySelector("text")?.getAttribute("text-anchor"),
			"end",
		);
		assert.strictEqual(second?.querySelector("text"), null);
		assert.strictEqual(
			second?.querySelector("circle")?.getAttribute("r"),
			"5.5",
		);
	});

	test("SwingCallout names the swing and the team that gained", async () => {
		const el = await render(
			<SwingCallout
				title="Biggest swing"
				detail="Q3 SEA Sack"
				side={1}
				team="ARI"
				change="+12%"
			/>,
		);
		assert.strictEqual(
			el.querySelector(".mc-wp-swing small")?.textContent,
			"Q3 SEA Sack",
		);
		const gain = el.querySelector(".mc-wp-swing > b");
		assert.strictEqual(classesOf(gain), "t1 mc-team-ink");
		assert.strictEqual(gain?.textContent, "ARI +12%");
	});
});

describe("match center breakdowns", () => {
	test("LaneMap tiles each lane under the line and the backfield", async () => {
		const el = await render(
			<LaneMap
				tiles={[
					{
						key: "left",
						tone: "good",
						title: "Left",
						value: "4.2",
						sub: "5 att",
					},
					{
						key: "mid",
						tone: "none",
						title: "Middle",
						value: "-",
						sub: "0 att",
					},
				]}
				line={["TE", "LT"]}
				backs={{ quarterback: "QB", runningBack: "RB" }}
			>
				<ToneKey below items={[{ tone: "good", label: "Good" }]} />
			</LaneMap>,
		);
		const tiles = [...el.querySelectorAll(".mc-lanetiles .tile")];
		assert.deepStrictEqual(tiles.map(classesOf), ["tile good", "tile none"]);
		assert.strictEqual(tiles[0]?.getAttribute("title"), "Left");
		assert.strictEqual(el.querySelectorAll(".mc-oline span").length, 2);
		assert.strictEqual(el.querySelector(".mc-backs .rb")?.textContent, "RB");
		assert.strictEqual(el.querySelectorAll(".mc-lanemap > .ds-key").length, 1);
	});

	test("GroupingRow shows the roles and a share meter", async () => {
		const el = await render(
			<GroupingList>
				<GroupingRow
					code="11"
					codeLabel="Personnel"
					roles={["RB", "TE", "WR"]}
					rolesLabel="RB, TE, WR"
					share={0.25}
					note="12 snaps"
					percent="25%"
				/>
			</GroupingList>,
		);
		assert.strictEqual(
			el.querySelector(".roles")?.getAttribute("aria-label"),
			"RB, TE, WR",
		);
		assert.deepStrictEqual(
			[...el.querySelectorAll(".roles i")].map(classesOf),
			["rb", "te", "wr"],
		);
		assert.strictEqual(
			el.querySelector<HTMLElement>(".mc-meter u")?.style.width,
			"25%",
		);
		assert.strictEqual(el.querySelector("b.pct")?.textContent, "25%");
	});

	test("DownRow carries a split bar that empties when no play ran", async () => {
		const el = await render(
			<>
				<DownList>
					<DownRow
						down="1st"
						bar={<PlaySplitBar pass={3} run={1} />}
						note="75% pass"
						yards="5.0 per play"
					/>
				</DownList>
				<PlaySplitBar pass={0} run={0} />
			</>,
		);
		const [full, empty] = [...el.querySelectorAll(".mc-split-bar")];
		assert.strictEqual(
			full?.querySelector<HTMLElement>("i.pass")?.style.flexGrow,
			"3",
		);
		assert.strictEqual(
			full?.querySelector<HTMLElement>("i.run")?.style.flexGrow,
			"1",
		);
		assert.strictEqual(empty?.children.length, 0);
		assert.strictEqual(
			el.querySelector(".mc-downs .ypp")?.textContent,
			"5.0 per play",
		);
	});

	test("ToneKeyInline is a span key that sits in a heading line", async () => {
		const el = await render(
			<ToneKeyInline
				items={[
					{ tone: "pass", label: "Pass" },
					{ tone: "run", label: "Run" },
				]}
			/>,
		);
		assert.strictEqual(el.querySelector("span.ds-key")?.children.length, 2);
		assert.strictEqual(
			el.querySelector(".mc-tone.run")?.parentElement?.textContent,
			"Run",
		);
	});

	test("FieldFrame closes the field with its key, and FrontList lists fronts", async () => {
		const el = await render(
			<>
				<FieldFrame legend="legend">
					<svg />
				</FieldFrame>
				<FrontList>
					<li>4-3-4</li>
				</FrontList>
			</>,
		);
		assert.strictEqual(el.querySelector(".mc-field > svg") !== null, true);
		assert.strictEqual(
			el.querySelector(".mc-field-key > .ds-key")?.textContent,
			"legend",
		);
		assert.strictEqual(el.querySelectorAll("ul.mc-fronts > li").length, 1);
	});

	test("FieldLogo paints a square image at its place", async () => {
		const el = await render(
			inSvg(<FieldLogo href="/sea.png" x={10} y={20} size={30} />),
		);
		const logo = el.querySelector("image.logo");
		assert.strictEqual(logo?.getAttribute("href"), "/sea.png");
		assert.strictEqual(logo?.getAttribute("width"), "30");
		assert.strictEqual(logo?.getAttribute("height"), "30");
	});
});
