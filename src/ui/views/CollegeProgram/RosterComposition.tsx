import type { View } from "@fne/contract";
import { Key, KeyItem, Panel, SectionHeading, Stack } from "@fne/ui";
import { StackedBar, type StackedBarSegment } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type Page = NonNullable<
	Extract<View<"collegeProgram">, { building: false }>["page"]
>;
type Row = Page["roster"]["rows"][number];
type Tone = StackedBarSegment["tone"];

const TEXT = copy.college.program.roster.composition;
const UNITS = copy.college.program.units;
const SENIOR_YEAR = TEXT.years.length;
const TONES: Tone[] = ["accent", "ink", "grey", "light"];
const TONE_COLOR: Record<Tone, string> = {
	accent: "var(--accent)",
	ink: "var(--ink-3)",
	grey: "var(--ink-4)",
	light: "var(--line)",
	worse: "var(--worse)",
};

const GROUPS: { id: Row["group"]; name: string }[] = [
	{ id: "offense", name: UNITS.offense },
	{ id: "defense", name: UNITS.defense },
	{ id: "special", name: UNITS.special },
];

// A redshirt year does not count toward the class
const yearOf = ({ classYear, redshirt }: Row) =>
	Math.min(
		SENIOR_YEAR,
		Math.max(1, classYear - Number(redshirt && classYear > 1)),
	);

const segmentsOf = (names: string[], counts: number[]): StackedBarSegment[] =>
	names.flatMap((name, i) => {
		const count = counts[i] ?? 0;
		return count > 0
			? [
					{
						label: fill(TEXT.segment, { name, count }),
						value: count,
						tone: TONES[i]!,
					},
				]
			: [];
	});

const countBy = (rows: Row[], size: number, index: (row: Row) => number) =>
	rows.reduce(
		(counts, row) => counts.with(index(row), counts[index(row)]! + 1),
		Array.from({ length: size }, () => 0),
	);

const Composition = ({
	heading,
	segments,
	total,
}: {
	heading: string;
	segments: StackedBarSegment[];
	total: number;
}) => (
	<Stack gap="sm">
		<SectionHeading>{heading}</SectionHeading>
		<StackedBar segments={segments} domain={[0, total]} label={heading} />
		<Key>
			{segments.map((segment) => (
				<KeyItem
					key={segment.label}
					kind="square"
					color={TONE_COLOR[segment.tone]}
				>
					{segment.label}
				</KeyItem>
			))}
		</Key>
	</Stack>
);

export const RosterComposition = ({ rows }: { rows: Row[] }) => {
	if (rows.length === 0) {
		return null;
	}
	const years = countBy(rows, SENIOR_YEAR, (row) => yearOf(row) - 1);
	const groups = countBy(rows, GROUPS.length, (row) =>
		GROUPS.findIndex((group) => group.id === row.group),
	);
	return (
		<Panel title={TEXT.title} span={12}>
			<Stack>
				<Composition
					heading={TEXT.classYear}
					segments={segmentsOf([...TEXT.years], years)}
					total={rows.length}
				/>
				<Composition
					heading={TEXT.group}
					segments={segmentsOf(
						GROUPS.map((group) => group.name),
						groups,
					)}
					total={rows.length}
				/>
			</Stack>
		</Panel>
	);
};
