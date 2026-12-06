import { pct, signed } from "@fne/kernel";
import { useState } from "react";
import {
	BarList,
	Button,
	Checkbox,
	Cluster,
	Field,
	FormGrid,
	Notice,
	NumberField,
	Popover,
	RadioGroup,
	Stack,
	Table,
	EmptyState,
	FieldRow,
	Grid,
	Icon,
	InfoTip,
	Key,
	KeyItem,
	KeyValues,
	Meter,
	OddsBar,
	Panel,
	PercentileTrack,
	Prose,
	Segmented,
	SeasonStrip,
	Select,
	type StripSlot,
	SplitBar,
	StatGrid,
	Tag,
	TeamMark,
	Text,
	TextArea,
	TextButton,
	TextField,
	Ticks,
	RangeCell,
	ScaleHead,
	Tip,
	Tooltip,
	rangeText,
	type Column,
	GLYPHS,
	CellSelect,
	IconButton,
	SheetHead,
	type GlyphName,
	type IconName,
	type SortDir,
} from "@fne/ui";
import {
	CURRENT_SEASON,
	GRADES,
	PERCENTILES,
	SALARIES,
	SEASONS,
	TEAMS,
	type SeasonRow,
} from "./fixtures.ts";
import { Forms } from "./Forms.tsx";
import { DealParts } from "./DealParts.tsx";
import { ScoutingMarks } from "./ScoutingMarks.tsx";
import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { money } from "../../components/domain/money.ts";
import { RangeTrack, roundRange } from "../../components/domain/RangeTrack.tsx";

const TEXT = copy.designComponents;

const COLUMNS: Column<SeasonRow>[] = [
	{
		key: "season",
		label: TEXT.columns.season,
		align: "left",
		cell: (r) => r.season,
		total: TEXT.career,
	},
	{ key: "team", label: TEXT.columns.team, align: "left", cell: (r) => r.team },
	{
		key: "games",
		label: TEXT.columns.games,
		sortable: true,
		cell: (r) => r.games,
		total: 73,
	},
	{
		key: "cmp",
		label: TEXT.columns.completions,
		sortable: true,
		cell: (r) => r.cmp,
		total: "1,564",
	},
	{
		key: "att",
		label: TEXT.columns.attempts,
		sortable: true,
		cell: (r) => r.att,
		total: "2,398",
	},
	{
		key: "yds",
		label: TEXT.columns.yards,
		sortable: true,
		cell: (r) => r.yds.toLocaleString("en-US"),
		total: "17,837",
	},
	{
		key: "td",
		label: TEXT.columns.touchdowns,
		sortable: true,
		cell: (r) => r.td,
		total: 115,
	},
	{
		key: "int",
		label: TEXT.columns.interceptions,
		sortable: true,
		cell: (r) => r.int,
		total: 48,
	},
	{
		key: "epa",
		label: TEXT.columns.epa,
		tip: TEXT.columns.epaTip,
		sortable: true,
		cell: (r) => signed(r.epa, 2),
		total: "+0.09",
	},
];

const sortRows = (rows: SeasonRow[], key: string, dir: SortDir) => {
	const field = key as keyof SeasonRow;
	const sign = dir === "asc" ? 1 : -1;
	return rows.toSorted((a, b) => (a[field] > b[field] ? sign : -sign));
};

const SeasonTable = () => {
	const [sort, setSort] = useState<{ key: string; dir: SortDir }>({
		key: "season",
		dir: "asc",
	});
	const onSort = (key: string) =>
		setSort((prev) => ({
			key,
			dir: prev.key === key && prev.dir === "desc" ? "asc" : "desc",
		}));
	return (
		<Panel
			title={TEXT.seasonStats.title}
			meta={TEXT.seasonStats.meta}
			span={12}
			flush
		>
			<Table
				columns={COLUMNS}
				rows={sortRows(SEASONS, sort.key, sort.dir)}
				rowKey={(r) => r.season}
				isSubject={(r) => r.season === CURRENT_SEASON}
				sort={{ ...sort, onSort }}
			/>
		</Panel>
	);
};

type DepthRow = { pid: number; name: string; pos: string; age: number };

const RECEIVERS: DepthRow[] = [
	{ pid: 1, name: "Malik Turner", pos: "WR", age: 27 },
	{ pid: 2, name: "Devon Reyes", pos: "WR", age: 24 },
	{ pid: 3, name: "Chris Okafor", pos: "WR", age: 30 },
	{ pid: 4, name: "Sam Whitfield", pos: "WR", age: 22 },
	{ pid: 5, name: "Andre Lowell", pos: "TE", age: 26 },
];

const DEPTH_COLUMNS: Column<DepthRow>[] = [
	{ key: "name", label: TEXT.depth.player, align: "left", cell: (r) => r.name },
	{ key: "pos", label: TEXT.depth.pos, align: "left", cell: (r) => r.pos },
	{ key: "age", label: TEXT.depth.age, cell: (r) => r.age },
];

const DepthOrder = () => {
	const [rows, setRows] = useState(RECEIVERS);
	return (
		<Panel title={TEXT.depth.title} meta={TEXT.depth.meta} span={6} flush>
			<Table
				columns={DEPTH_COLUMNS}
				rows={rows}
				rowKey={(r) => r.pid}
				reorder={{
					onReorder: setRows,
					handleLabel: (r) => fill(TEXT.depth.moveHandle, { name: r.name }),
					cut: 3,
				}}
			/>
		</Panel>
	);
};

const Stats = () => (
	<Panel title={TEXT.contract.title} meta={TEXT.contract.meta} span={6}>
		<StatGrid
			items={[
				{
					label: TEXT.contract.capHit,
					value: money(31200),
					note: TEXT.contract.capHitNote,
				},
				{
					label: TEXT.contract.yearsLeft,
					value: 3,
					note: TEXT.contract.yearsLeftNote,
				},
				{
					label: TEXT.contract.deadMoney,
					value: money(22400),
					note: TEXT.contract.deadMoneyNote,
					tip: TEXT.contract.deadMoneyTip,
				},
			]}
		/>
	</Panel>
);

const Record = () => (
	<Panel title={TEXT.record.title} meta={TEXT.record.meta} span={3}>
		<StatGrid
			size="sm"
			columns={2}
			items={[
				{ label: TEXT.record.record, value: "8–3" },
				{ label: TEXT.record.differential, value: "+64" },
				{ label: TEXT.record.lastFive, value: "W W L W W" },
				{ label: TEXT.record.remaining, value: 6 },
			]}
		/>
	</Panel>
);

const KeyValueDemo = () => (
	<Panel title={TEXT.thirdDown.title} meta={TEXT.thirdDown.meta} span={3}>
		<KeyValues
			items={[
				{ label: TEXT.thirdDown.conversions, value: "7/12" },
				{ label: TEXT.thirdDown.averageDistance, value: "5.8 yds" },
				{
					label: TEXT.thirdDown.successRate,
					value: "58%",
					tip: TEXT.thirdDown.successRateTip,
				},
				{ label: TEXT.thirdDown.sacksTaken, value: 1 },
			]}
		/>
	</Panel>
);

const Controls = () => {
	const [split, setSplit] = useState<"career" | "season" | "last4">("season");
	const [auto, setAuto] = useState(true);
	return (
		<Panel
			title={TEXT.controls.title}
			meta={TEXT.controls.meta}
			span={6}
			actions={<TextButton>{TEXT.controls.showAll}</TextButton>}
		>
			<Segmented
				label={TEXT.controls.split}
				value={split}
				onChange={setSplit}
				items={[
					{ id: "career", label: TEXT.career },
					{ id: "season", label: "2026" },
					{ id: "last4", label: TEXT.controls.lastFour },
				]}
			/>
			<Cluster>
				<Button variant="primary">{TEXT.controls.offerContract}</Button>
				<Button>{TEXT.controls.requestReport}</Button>
				<Button variant="quiet">{TEXT.controls.compare}</Button>
				<IconButton icon="star" label={TEXT.controls.watch} />
				<Button disabled title={TEXT.controls.tradeDeadlinePassed}>
					{TEXT.controls.tradeFor}
				</Button>
			</Cluster>
			<Select defaultValue="qb" aria-label={TEXT.controls.position}>
				<option value="qb">{TEXT.controls.quarterbacks}</option>
				<option value="rb">{TEXT.controls.runningBacks}</option>
				<option value="wr">{TEXT.controls.wideReceivers}</option>
			</Select>
			<CellSelect
				label={TEXT.controls.gameCell}
				shown={TEXT.controls.gameCellShown}
				defaultValue="away"
			>
				<option value="away">{TEXT.controls.gameCellShown}</option>
				<option value="home">{TEXT.controls.gameCellHome}</option>
			</CellSelect>
			<Checkbox
				label={TEXT.controls.autoTicketPrice}
				checked={auto}
				onChange={setAuto}
			/>
		</Panel>
	);
};

const Forms = () => {
	const [name, setName] = useState("Atlanta Falcons");
	const [capacity, setCapacity] = useState("8,000");
	const [notes, setNotes] = useState("");
	const [mode, setMode] = useState<"one" | "many">("one");
	return (
		<Panel title={TEXT.forms.title} meta={TEXT.forms.meta} span={6}>
			<FormGrid columns={2}>
				<Field label={TEXT.forms.teamName} hint={TEXT.forms.teamNameHint}>
					<TextField
						label={TEXT.forms.teamName}
						placeholder={TEXT.forms.teamName}
						value={name}
						onChange={setName}
					/>
				</Field>
				<Field label={TEXT.forms.capacity} error={TEXT.forms.capacityError}>
					<NumberField
						label={TEXT.forms.capacity}
						value={capacity}
						onChange={setCapacity}
						min={10000}
						max={100000}
					/>
				</Field>
				<Field label={TEXT.forms.region}>
					<Select defaultValue="qb" aria-label={TEXT.forms.region}>
						<option value="qb">{TEXT.controls.quarterbacks}</option>
					</Select>
				</Field>
				<Field label={TEXT.forms.colors}>
					<Popover
						label={TEXT.forms.colors}
						trigger={(props) => <Button {...props}>{TEXT.forms.pick}</Button>}
					>
						<Text tone="sub">{TEXT.forms.hex}</Text>
					</Popover>
				</Field>
			</FormGrid>
			<Field label={TEXT.forms.notes}>
				<TextArea label={TEXT.forms.notes} value={notes} onChange={setNotes} />
			</Field>
			<RadioGroup
				label={TEXT.forms.mode}
				value={mode}
				onChange={setMode}
				options={[
					{
						id: "one",
						label: TEXT.forms.modeOne,
						hint: TEXT.forms.modeOneHint,
					},
					{
						id: "many",
						label: TEXT.forms.modeMany,
						hint: TEXT.forms.modeManyHint,
					},
				]}
			/>
			<Notice tone="warning">{TEXT.forms.warning}</Notice>
			<Cluster>
				<Button variant="danger">{TEXT.forms.delete}</Button>
			</Cluster>
		</Panel>
	);
};

const Tips = () => (
	<Panel
		title={TEXT.tips.title}
		meta={TEXT.tips.meta}
		tip={TEXT.tips.panelTip}
		span={6}
		actions={
			<InfoTip
				label={TEXT.tips.winProbability}
				tip={TEXT.tips.winProbabilityTip}
			/>
		}
	>
		<p>
			{richInline(TEXT.tips.sentence, {
				epa: <Tip tip={TEXT.tips.epaTip}>{TEXT.tips.epaTerm}</Tip>,
				cpoe: <Tip tip={TEXT.tips.cpoeTip}>{TEXT.tips.cpoeTerm}</Tip>,
			})}
		</p>
		<Cluster>
			<Tooltip tip={TEXT.tips.tooltipTip}>
				<Button variant="secondary">{TEXT.tips.tooltipTarget}</Button>
			</Tooltip>
		</Cluster>
		<Key>
			<KeyItem kind="line" color="var(--accent)">
				{TEXT.tips.keyHale}
			</KeyItem>
			<KeyItem kind="dashed">{TEXT.tips.keyLeague}</KeyItem>
			<KeyItem kind="band">{TEXT.range}</KeyItem>
			<KeyItem kind="dot">{TEXT.tips.keyOthers}</KeyItem>
			<KeyItem kind="square" color="var(--better)">
				{TEXT.tips.keyAbove}
			</KeyItem>
		</Key>
	</Panel>
);

const Percentiles = () => (
	<Panel title={TEXT.percentiles.title} meta={TEXT.percentiles.meta} span={6}>
		<BarList
			label={TEXT.percentiles.label}
			rows={PERCENTILES.map((row) => ({
				key: row.stat,
				label: row.stat,
				bar: <PercentileTrack percentile={row.percentile} />,
				value: row.value,
			}))}
		/>
	</Panel>
);

const Salaries = () => (
	<Panel title={TEXT.salaries.title} meta={TEXT.salaries.meta} span={6}>
		<BarList
			label={TEXT.salaries.label}
			rows={SALARIES.map((row) => ({
				key: row.name,
				label: row.name,
				note: row.team,
				subject: row.subject,
				bar: (
					<Meter
						value={row.salary}
						domain={[0, 45000]}
						tone={row.subject ? "accent" : "grey"}
					/>
				),
				value: money(row.salary),
			}))}
		/>
	</Panel>
);

const RANGE_DOMAIN = [20, 100] as const;

const Ranges = () => (
	<Panel title={TEXT.ranges.title} meta={TEXT.ranges.meta} span={6}>
		<BarList
			label={TEXT.ranges.label}
			rows={GRADES.map((row) => ({
				key: row.attr,
				label: row.attr,
				subject: row.key,
				bar: (
					<RangeTrack range={row.range} domain={RANGE_DOMAIN} reference={64} />
				),
				value: rangeText(...roundRange(row.range)),
			}))}
			scale={<Ticks values={[20, 40, 60, 80, 100]} domain={RANGE_DOMAIN} />}
		/>
		<Key>
			<KeyItem kind="band">{TEXT.range}</KeyItem>
			<KeyItem kind="line" color="var(--ink)">
				{TEXT.ranges.average}
			</KeyItem>
		</Key>
	</Panel>
);

const RANGE_CELL_TICKS = [20, 60, 100];

const RANGE_CELL_COLUMNS: Column<(typeof GRADES)[number]>[] = [
	{
		key: "attr",
		label: TEXT.rangeCells.attribute,
		align: "left",
		cell: (row) => row.attr,
	},
	{
		key: "range",
		label: (
			<ScaleHead
				label={TEXT.rangeCells.range}
				values={RANGE_CELL_TICKS}
				domain={RANGE_DOMAIN}
			/>
		),
		align: "left",
		cell: (row) => (
			<RangeCell>
				<RangeTrack range={row.range} domain={RANGE_DOMAIN} />
				{rangeText(...roundRange(row.range))}
			</RangeCell>
		),
	},
];

const RangeCells = () => (
	<Panel
		title={TEXT.rangeCells.title}
		meta={TEXT.rangeCells.meta}
		span={6}
		flush
	>
		<Table
			dense
			columns={RANGE_CELL_COLUMNS}
			rows={GRADES}
			rowKey={(row) => row.attr}
		/>
	</Panel>
);

const Splits = () => (
	<Panel title={TEXT.splits.title} meta={TEXT.splits.meta} span={6}>
		<Stack gap="sm">
			<SplitBar
				segments={[
					{ label: TEXT.splits.atlYards, value: 412, tone: "accent" },
					{ label: TEXT.splits.bosYards, value: 338, tone: "grey" },
				]}
			/>
			<SplitBar
				segments={[
					{ label: TEXT.splits.pass, value: 64, color: "var(--accent)" },
					{ label: TEXT.splits.run, value: 31, color: "var(--accent-band)" },
					{ label: TEXT.splits.sacks, value: 5, tone: "worse" },
				]}
			/>
		</Stack>
	</Panel>
);

const ICONS: IconName[] = [
	"info",
	"search",
	"chevronDown",
	"chevronUp",
	"chevronLeft",
	"chevronRight",
	"arrowUp",
	"arrowDown",
	"close",
	"check",
	"news",
	"account",
	"settings",
	"compare",
	"injury",
	"play",
	"pause",
	"step",
	"fastForward",
];

const GLYPH_NAMES = Object.keys(GLYPHS) as GlyphName[];

const Identity = () => (
	<Panel title={TEXT.identity.title} meta={TEXT.identity.meta} span={6}>
		<Cluster gap="md">
			{(["sm", "md", "lg", "xl"] as const).map((size) => (
				<TeamMark key={size} team={TEAMS.atl!} size={size} />
			))}
			<TeamMark team={TEAMS.bos!} size="lg" />
			<TeamMark team={TEAMS.exp!} size="lg" />
		</Cluster>
		<Cluster gap="md">
			{ICONS.map((name) => (
				<Icon key={name} name={name} label={name} />
			))}
		</Cluster>
		<div className="ds-glyph-sheet">
			{GLYPH_NAMES.map((name) => (
				<Icon key={name} name={name} label={name} />
			))}
		</div>
		<Cluster>
			<Tag tone="alert">{TEXT.identity.outThreeWeeks}</Tag>
			<Tag>{TEXT.identity.expiring}</Tag>
			<Tag>{TEXT.identity.rookieDeal}</Tag>
			<Tag tone="live">{TEXT.identity.live}</Tag>
		</Cluster>
		<EmptyState>{TEXT.identity.noInjuries}</EmptyState>
	</Panel>
);

const TONES = TEXT.textTones;

const TextTones = () => (
	<Panel title={TONES.title} meta={TONES.meta} span={6}>
		<Stack gap="sm">
			<span>
				{TONES.name}
				<Text tone="sub">{TONES.sub}</Text>
			</span>
			<Text tone="muted">{TONES.muted}</Text>
			<Cluster gap="md">
				<Text tone="win">{TONES.win}</Text>
				<Text tone="loss">{TONES.loss}</Text>
			</Cluster>
			<Cluster gap="md">
				<Text tone="better">{TONES.better}</Text>
				<Text tone="worse">{TONES.worse}</Text>
				<Text tone="alert">{TONES.alert}</Text>
			</Cluster>
			<Text tone="sub" clamp={1}>
				{TONES.clamped}
			</Text>
			<Prose>
				<p>{TONES.prose}</p>
			</Prose>
			<FieldRow>
				<Select aria-label={TONES.fieldPlayer}>
					<option>{TONES.name}</option>
				</Select>
				<Select aria-label={TONES.fieldSeason}>
					<option>{CURRENT_SEASON}</option>
				</Select>
			</FieldRow>
		</Stack>
	</Panel>
);

const STRIP_WEEKS = [
	{ week: 8, opp: "BOS", won: true },
	{ week: 9, opp: "NYC", won: false },
	{ week: 10, opp: "DAL", won: undefined },
	{ week: 11, opp: "SEA", won: undefined },
];

const stripSlots = (picked: number): StripSlot[] =>
	STRIP_WEEKS.map(({ week, opp, won }, i) => ({
		key: week,
		kind: "game",
		top: week,
		bottom: opp,
		title: fill(TEXT.seasonStrip.pick, { week, team: opp }),
		mark:
			won === undefined
				? {
						kind: "pick",
						label: fill(TEXT.seasonStrip.pick, { week, team: opp }),
						selected: picked === i,
						next: i === 2,
						onPick: () => undefined,
					}
				: { kind: "link", href: "#", content: won ? "W" : "L" },
	}));

const AWAY_CHANCE = 0.38;

const Sheet = () => (
	<Panel title={TEXT.sheetHead.title} meta={TEXT.sheetHead.meta} span={6}>
		<SheetHead
			media={<TeamMark team={TEAMS.atl!} size="xl" />}
			context={TEXT.sheetHead.context}
			title={TEXT.sheetHead.name}
			facts={[
				{ label: TEXT.sheetHead.position, value: TEXT.sheetHead.quarterback },
				{ label: TEXT.sheetHead.age, value: 27 },
			]}
			notice={
				<Text tone="loss">
					<Icon name="injury" />
					{TEXT.sheetHead.injury}
				</Text>
			}
		/>
	</Panel>
);

const Odds = () => (
	<Panel title={TEXT.oddsBar.title} meta={TEXT.oddsBar.meta} span={6}>
		<OddsBar
			sides={[
				{
					label: TEAMS.bos!.abbrev,
					text: pct(AWAY_CHANCE),
					value: AWAY_CHANCE,
					tone: "grey",
				},
				{
					label: TEAMS.atl!.abbrev,
					text: pct(1 - AWAY_CHANCE),
					value: 1 - AWAY_CHANCE,
					tone: "accent",
				},
			]}
		/>
	</Panel>
);

const Strip = () => (
	<Panel title={TEXT.seasonStrip.title} meta={TEXT.seasonStrip.meta} span={6}>
		<SeasonStrip label={TEXT.seasonStrip.label} slots={stripSlots(2)} />
	</Panel>
);

export const Components = () => (
	<Grid>
		<ScoutingMarks />
		<Stats />
		<Record />
		<KeyValueDemo />
		<SeasonTable />
		<DepthOrder />
		<Controls />
		<Forms />
		<Tips />
		<Percentiles />
		<Salaries />
		<Ranges />
		<RangeCells />
		<Splits />
		<Strip />
		<Odds />
		<Sheet />
		<Identity />
		<TextTones />
		<Forms />
		<DealParts />
	</Grid>
);
