import { Key, KeyItem, Stack } from "@fne/ui";
import { Lines, type LineReference, type LineSeries } from "@fne/ui";
import type { View } from "@fne/contract";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { seasonMarkers } from "../LeadersYears/markers.ts";

type OwnerMood = NonNullable<
	NonNullable<View<"message">["message"]>["ownerMoods"]
>;
type Season = OwnerMood[number];

const HEIGHT = 300;
const FIRED = -1;
const PERFECT = 3;
const TOTAL_LEVELS = [
	{ min: 2, key: "excellent" },
	{ min: 1, key: "good" },
	{ min: 0, key: "fair" },
	{ min: FIRED, key: "poor" },
] as const;
const PART_LEVELS = [
	{ min: 0.5, key: "strong" },
	{ min: 0, key: "fair" },
	{ min: -0.5, key: "weak" },
] as const;

const words = copy.message.ownerMood;

// The mood is a hidden score, so the tip names a level instead of a decimal
const totalWord = (total: number) =>
	words.scale.level[
		TOTAL_LEVELS.find((level) => total >= level.min)?.key ?? "fired"
	];

const partWord = (value: number) =>
	words.scale.part[
		PART_LEVELS.find((level) => value >= level.min)?.key ?? "poor"
	];

const PARTS = [
	{ key: "wins", label: words.wins, tone: "ink" },
	{ key: "playoffs", label: words.playoffs, tone: "muted" },
	{ key: "money", label: words.money, tone: "muted", dashed: true },
] as const;

const series = (moods: OwnerMood): LineSeries[] => [
	...PARTS.map(({ key, label, tone }) => ({
		key,
		label,
		tone,
		values: moods.map((mood) => mood[key]),
	})),
	{
		key: "total",
		label: words.total,
		tone: "accent",
		values: moods.map((mood) => mood.total),
	},
];

const REFERENCES: LineReference[] = [
	{ value: PERFECT, label: words.perfect, tone: "muted" },
	{ value: FIRED, label: words.fired, tone: "ink" },
];

const SeasonTip = ({ mood }: { mood: Season }) => (
	<>
		<b>{mood.season}</b>
		{mood.seasonInfo ? (
			<>
				{helpers.formatRecord(mood.seasonInfo)}, {mood.seasonInfo.roundsWonText}
				<br />
				{fill(words.profit, {
					amount: helpers.formatCurrency(mood.seasonInfo.profit, "M"),
				})}
				<br />
			</>
		) : null}
		{words.scale.total} {totalWord(mood.total)}
		{PARTS.map(({ key, label }) => (
			<div key={key}>
				{label} {partWord(mood[key])}
			</div>
		))}
	</>
);

const MoodKey = () => (
	<Key>
		<KeyItem kind="line" color="var(--accent)">
			{words.total}
		</KeyItem>
		{PARTS.map((part) => (
			<KeyItem
				key={part.key}
				kind={"dashed" in part ? "dotted" : "line"}
				color={part.tone === "ink" ? "var(--ink-3)" : "var(--ink-4)"}
			>
				{part.label}
			</KeyItem>
		))}
		<KeyItem kind="dashed">{words.fired}</KeyItem>
	</Key>
);

const OwnerMoodsChart = ({ ownerMoods }: { ownerMoods: OwnerMood }) => (
	<Stack>
		<MoodKey />
		<Lines
			x={ownerMoods.map((mood) => ({
				key: mood.season,
				label: String(mood.season),
			}))}
			series={series(ownerMoods)}
			format={(v) => String(Math.round(v))}
			height={HEIGHT}
			label={words.aria}
			xTitle={copy.terms.season.label}
			yTitle={words.yTitle}
			references={REFERENCES}
			markers={seasonMarkers(
				ownerMoods.map((mood) => !!mood.seasonInfo?.champ),
				words.wonTitle,
			)}
			tip={(i) => <SeasonTip mood={ownerMoods[i]!} />}
		/>
	</Stack>
);

export default OwnerMoodsChart;
