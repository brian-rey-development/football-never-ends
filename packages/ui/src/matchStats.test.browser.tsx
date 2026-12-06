import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, assert, describe, test } from "vitest";
import {
	AnalyticsHead,
	AnalyticsPage,
	BallMark,
	BoardCenter,
	BoxPair,
	BoxStack,
	BoxTable,
	BoxTop,
	BroadcastControls,
	DriveText,
	DropbackBars,
	FocusButton,
	GamecastColumn,
	GamecastGrid,
	KeyValueList,
	KpiList,
	LeaderGroup,
	LeaderList,
	LineScore,
	LiveStatus,
	MatchNotice,
	MatchSelect,
	MatchSurface,
	ModuleGrid,
	PlayerAvatar,
	PlayerCell,
	PlayerSplit,
	PlayerStack,
	ShareBars,
	StatTable,
	TeamCompare,
	TeamViewSection,
	TimeoutDots,
	WinBody,
	WinNow,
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

const texts = (el: Element, selector: string) =>
	[...el.querySelectorAll(selector)].map((node) => node.textContent);

const COLUMNS = [
	{ key: "a", label: "Att" },
	{ key: "b", label: "Yds", lead: true },
];

const ROW = {
	key: 1,
	href: "/p/1",
	name: "J. Smith",
	pos: "QB",
	cells: [3, 40],
};

describe("match center stats: scores and tables", () => {
	test("LineScore marks the leader and falls back to an empty logo slot", async () => {
		const el = await render(
			<LineScore
				headings={["Q1", "Q2"]}
				totalLabel="Total"
				rows={[
					{
						side: 1,
						leads: false,
						region: "Arizona",
						name: "Cardinals",
						periods: [3, "–"],
						total: 3,
					},
					{
						side: 0,
						leads: true,
						imgURL: "/a.png",
						region: "Seattle",
						name: "Seahawks",
						periods: [7, 0],
						total: 7,
					},
				]}
			/>,
		);
		assert.deepStrictEqual(
			[...el.querySelectorAll("tbody tr")].map((tr) => tr.className),
			["t1", "t0 lead"],
		);
		assert.strictEqual(el.querySelector("span.mc-ls-logo")?.tagName, "SPAN");
		assert.strictEqual(
			el.querySelector("img.mc-ls-logo")?.getAttribute("alt"),
			"",
		);
		assert.deepStrictEqual(texts(el, "thead th"), ["", "Q1", "Q2", "Total"]);
		assert.strictEqual(el.querySelector("th.total")?.textContent, "Total");
	});

	test("BoxTable lists players, marks the lead column and shows a total and a toggle", async () => {
		let toggled = 0;
		const el = await render(
			<BoxStack>
				<BoxTop>top</BoxTop>
				<BoxPair>
					<BoxTable
						side={1}
						logo={{ title: "Arizona Cardinals", abbrev: "ARI" }}
						columns={COLUMNS}
						rows={[ROW]}
						total={{ label: "Team", cells: [3, 40] }}
						none="None"
						more={{
							label: "Show all 9",
							expanded: false,
							onToggle: () => {
								toggled += 1;
							},
						}}
					/>
				</BoxPair>
			</BoxStack>,
		);
		const wrap = el.querySelector(".mc-box .mc-box-pair .ds-table-wrap");
		assert.isTrue(wrap?.classList.contains("t1"));
		assert.strictEqual(
			wrap?.querySelector("th.l .mc-team-ink")?.textContent,
			"ARI",
		);
		assert.deepStrictEqual(texts(el, "thead th.lead"), ["Yds"]);
		assert.strictEqual(
			el.querySelector("tbody a")?.getAttribute("href"),
			"/p/1",
		);
		assert.strictEqual(el.querySelector("tbody .pos")?.textContent, "QB");
		assert.deepStrictEqual(texts(el, "tfoot td"), ["Team", "3", "40"]);
		const more = el.querySelector<HTMLButtonElement>("button.mc-more");
		assert.strictEqual(more?.getAttribute("aria-expanded"), "false");
		await act(() => more?.click());
		assert.strictEqual(toggled, 1);
	});

	test("BoxTable shows a logo image or a none row spanning every column", async () => {
		const el = await render(
			<BoxTable
				side={0}
				logo={{ imgURL: "/s.png", title: "Seattle Seahawks", abbrev: "SEA" }}
				columns={COLUMNS}
				rows={[]}
				none="None"
			/>,
		);
		assert.strictEqual(
			el.querySelector("img.mc-box-logo")?.getAttribute("title"),
			"Seattle Seahawks",
		);
		const none = el.querySelector("td.none");
		assert.strictEqual(none?.getAttribute("colspan"), "3");
		assert.isNull(el.querySelector("tfoot"));
		assert.isNull(el.querySelector("button.mc-more"));
	});

	test("StatTable and PlayerCell build the player table", async () => {
		const el = await render(
			<StatTable
				players
				first="Player"
				columns={[{ key: "yds", label: "Yds" }]}
				rows={[
					{
						key: 1,
						lead: (
							<PlayerCell
								avatar={<PlayerAvatar />}
								href="/p/1"
								name="A. Brown"
								pos="RB"
							/>
						),
						cells: [71],
					},
				]}
			/>,
		);
		assert.isTrue(el.querySelector("table")?.classList.contains("mc-players"));
		assert.strictEqual(el.querySelector("th.ds-left")?.textContent, "Player");
		const who = el.querySelector("td.ds-left .mc-who");
		assert.strictEqual(
			who?.querySelector("span.mc-avatar")?.getAttribute("aria-hidden"),
			"true",
		);
		assert.isTrue(who?.querySelector("small")?.classList.contains("ds-muted"));
		assert.strictEqual(texts(el, "tbody td")[1], "71");
	});
});

describe("match center stats: comparison and leaders", () => {
	test("TeamCompare puts the away team first and marks each row's leader", async () => {
		const el = await render(
			<TeamCompare
				teams={[{ abbrev: "SEA" }, { abbrev: "ARI", imgURL: "/a.png" }]}
				groups={[
					{
						title: "Production",
						rows: [
							{ key: "y", label: "Yards", values: ["300", "250"], leads: 0 },
						],
					},
				]}
				share={{
					title: "Yard share",
					shares: [300, 250],
					labels: ["55% SEA", "ARI 45%"],
				}}
			/>,
		);
		assert.deepStrictEqual(texts(el, ".mc-cmp-head b"), ["ARI", "SEA"]);
		assert.strictEqual(
			el.querySelector(".mc-cmp-head img.mc-cmp-logo")?.tagName,
			"IMG",
		);
		const row = el.querySelector(".mc-cmp-row");
		assert.deepStrictEqual(
			[...(row?.children ?? [])].map((c) => [
				c.tagName,
				c.className,
				c.textContent,
			]),
			[
				["SPAN", "", "250"],
				["EM", "", "Yards"],
				["SPAN", "lead", "300"],
			],
		);
		assert.deepStrictEqual(texts(el, ".mc-share-vals .mc-team-ink"), [
			"ARI 45%",
			"55% SEA",
		]);
		assert.strictEqual(
			el.querySelector<HTMLElement>(".mc-share-bar .t1")?.style.flexGrow,
			"250",
		);
	});

	test("TeamCompare leaves out the share when none is given", async () => {
		const el = await render(
			<TeamCompare
				teams={[{ abbrev: "SEA" }, { abbrev: "ARI" }]}
				groups={[]}
			/>,
		);
		assert.isNull(el.querySelector(".mc-share"));
	});

	test("LeaderGroup lists entries or says there are none", async () => {
		const el = await render(
			<LeaderList>
				<LeaderGroup
					title="Passing"
					none="None yet"
					entries={[
						{
							key: 1,
							side: 0,
							avatar: <PlayerAvatar />,
							href: "/p/1",
							name: "J. Smith",
							abbrev: "SEA",
							pos: "QB",
							detail: "18/25",
							value: 241,
							unit: "yds",
						},
					]}
				/>
				<LeaderGroup title="Rushing" none="None yet" entries={[]} />
			</LeaderList>,
		);
		const li = el.querySelector(".mc-leaders section li");
		assert.isTrue(li?.classList.contains("t0"));
		assert.strictEqual(
			li?.querySelector(".who small")?.textContent,
			"SEA QB · 18/25",
		);
		assert.strictEqual(li?.querySelector(".yds b")?.textContent, "241");
		assert.strictEqual(el.querySelector("p.mc-none")?.textContent, "None yet");
	});
});

describe("match center stats: player charts and stat lists", () => {
	test("ShareBars sizes each bar by its share", async () => {
		const el = await render(
			<PlayerStack side={1}>
				<PlayerSplit>
					<ShareBars
						title="Carry share"
						rows={[{ key: 1, name: "A. Brown", share: 0.25, text: "25%" }]}
					/>
				</PlayerSplit>
			</PlayerStack>,
		);
		assert.isTrue(el.querySelector(".mc-stack")?.classList.contains("t1"));
		assert.isTrue(
			el.querySelector(".mc-split")?.classList.contains("ds-column-table"),
		);
		assert.strictEqual(
			el.querySelector<HTMLElement>(".mc-shares u")?.style.width,
			"25%",
		);
		assert.strictEqual(el.querySelector(".mc-shares b")?.textContent, "25%");
	});

	test("DropbackBars splits a bar by outcome and keys the outcomes", async () => {
		const el = await render(
			<DropbackBars
				title="Dropbacks"
				outcomes={[
					{ key: "complete", label: "Complete" },
					{ key: "sack", label: "Sack" },
				]}
				rows={[
					{
						key: 1,
						name: "J. Smith",
						segments: [{ key: "complete", count: 18, title: "Complete, 18" }],
					},
				]}
			/>,
		);
		const segment = el.querySelector<HTMLElement>(".mc-db-bar i.complete");
		assert.strictEqual(segment?.style.flexGrow, "18");
		assert.strictEqual(segment?.getAttribute("title"), "Complete, 18");
		assert.deepStrictEqual(
			[...el.querySelectorAll(".ds-key i")].map((i) => i.className),
			["mc-db-key complete", "mc-db-key sack"],
		);
	});

	test("KpiList and KeyValueList render names, values and the optional sub line", async () => {
		const items = [
			{ key: "y", label: "Yards", value: 358, sub: "61 plays" },
			{ key: "p", label: "Plays", value: 61 },
		];
		const el = await render(
			<>
				<KpiList items={items} size="lg" />
				<KeyValueList items={items} />
			</>,
		);
		assert.isTrue(el.querySelector("dl.mc-kpis")?.classList.contains("lg"));
		assert.deepStrictEqual(texts(el, ".mc-kpis dd.sub"), ["61 plays"]);
		assert.deepStrictEqual(texts(el, "dl.mc-kv dt"), ["Yards", "Plays"]);
	});
});

describe("match center stats: analytics and layout", () => {
	test("AnalyticsHead holds the title, the line and the controls, and MatchSelect reports a pick", async () => {
		let picked = "";
		const el = await render(
			<AnalyticsPage>
				<AnalyticsHead title="Analytics" subtitle="Seattle · All">
					<MatchSelect
						label="Period"
						value="all"
						options={[
							["all", "All"],
							["q1", "First"],
						]}
						onChange={(value) => {
							picked = value;
						}}
					/>
				</AnalyticsHead>
				<ModuleGrid>modules</ModuleGrid>
			</AnalyticsPage>,
		);
		assert.strictEqual(
			el.querySelector(".mc-an-head h2")?.textContent,
			"Analytics",
		);
		assert.strictEqual(
			el.querySelector(".mc-an-head p")?.textContent,
			"Seattle · All",
		);
		const select = el.querySelector<HTMLSelectElement>(
			".mc-an-controls select.mc-select",
		);
		assert.strictEqual(select?.getAttribute("aria-label"), "Period");
		if (select) {
			select.value = "q1";
			await act(() =>
				select.dispatchEvent(new Event("change", { bubbles: true })),
			);
		}
		assert.strictEqual(picked, "q1");
		assert.strictEqual(el.querySelector(".mc-modules")?.textContent, "modules");
	});

	test("MatchSurface takes its kind, side and label", async () => {
		const el = await render(
			<>
				<MatchSurface kind="snapshot" side={1} label="Snapshot">
					x
				</MatchSurface>
				<MatchSurface kind="broadcast">y</MatchSurface>
			</>,
		);
		const [snapshot, broadcast] = [...el.querySelectorAll("section")];
		assert.strictEqual(snapshot?.className, "mc-surface mc-snapshot t1");
		assert.strictEqual(snapshot?.getAttribute("aria-label"), "Snapshot");
		assert.strictEqual(broadcast?.className, "mc-surface mc-broadcast");
	});

	test("the scoreboard parts mark timeouts, the ball, live status and the center", async () => {
		const el = await render(
			<>
				<TimeoutDots side={0} left={2} total={3} title="2 left" />
				<BallMark held={false} />
				<BallMark held title="SEA has the ball" />
				<LiveStatus>Live</LiveStatus>
				<BoardCenter heading="3rd" clock="8:41" situation="2nd and 7" />
				<BoardCenter heading="Final" summary={<i>by period</i>} />
				<DriveText side={1}>6 plays</DriveText>
			</>,
		);
		const dots = el.querySelector(".mc-timeouts");
		assert.isTrue(dots?.classList.contains("t0"));
		assert.deepStrictEqual(
			[...(dots?.children ?? [])].map((i) => i.className),
			["on", "on", ""],
		);
		assert.deepStrictEqual(
			[...el.querySelectorAll("i.mc-ball-mark")].map((i) => i.className),
			["mc-ball-mark off", "mc-ball-mark"],
		);
		assert.strictEqual(
			el.querySelector(".mc-status.live")?.textContent,
			" Live",
		);
		const [live, over] = [...el.querySelectorAll(".mc-board-center")];
		assert.strictEqual(live?.querySelector(".clock")?.textContent, "8:41");
		assert.strictEqual(live?.querySelector(".sit")?.textContent, "2nd and 7");
		assert.isNull(over?.querySelector(".clock"));
		assert.strictEqual(over?.querySelector("i")?.textContent, "by period");
		assert.isTrue(el.querySelector(".mc-drive-text")?.classList.contains("t1"));
	});

	test("the gamecast layout parts carry their classes", async () => {
		let focused = 0;
		const el = await render(
			<GamecastGrid>
				<GamecastColumn kind="side">a</GamecastColumn>
				<GamecastColumn>
					<BroadcastControls
						controls={
							<FocusButton
								label="Focus"
								title="Focus on the match"
								active={false}
								onClick={() => {
									focused += 1;
								}}
							/>
						}
						count="61 plays"
					/>
					<WinBody>
						<WinNow side={0} value="62%" change="+4 pp" />
					</WinBody>
				</GamecastColumn>
				<TeamViewSection title="Seattle Seahawks" toggle={<b>toggle</b>}>
					body
				</TeamViewSection>
			</GamecastGrid>,
		);
		assert.deepStrictEqual(
			[...el.querySelectorAll(".mc-grid > .mc-col")].map((c) => c.className),
			["mc-col side", "mc-col"],
		);
		assert.strictEqual(el.querySelector(".mc-count")?.textContent, "61 plays");
		assert.isTrue(el.querySelector("p.mc-wp-now")?.classList.contains("t0"));
		assert.strictEqual(
			el.querySelector(".mc-team-view .mc-section-head h2")?.textContent,
			"Seattle Seahawks",
		);
		const button = el.querySelector<HTMLButtonElement>("button.mc-focus-btn");
		assert.strictEqual(button?.getAttribute("title"), "Focus on the match");
		assert.isNotNull(button?.querySelector("svg"));
		await act(() => button?.click());
		assert.strictEqual(focused, 1);
	});

	test("MatchNotice dismisses itself through its button", async () => {
		let dismissed = 0;
		const el = await render(
			<MatchNotice
				dismiss="Dismiss"
				onDismiss={() => {
					dismissed += 1;
				}}
			>
				Leaving saves the result
			</MatchNotice>,
		);
		const notice = el.querySelector("p.mc-notice");
		assert.isTrue(notice?.textContent?.startsWith("Leaving saves the result"));
		await act(() => notice?.querySelector("button")?.click());
		assert.strictEqual(dismissed, 1);
	});
});
