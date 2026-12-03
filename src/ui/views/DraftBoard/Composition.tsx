import { POSITIONS } from "@fne/football";
import type { BoardProspect } from "../../../common/draftBoard.ts";
import {
	Panel,
	StackedColumns,
	type StackSeries,
	type StackTone,
	type StackedColumn,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { tierName, type BoardState } from "./model.ts";

const COMPOSITION = copy.draftBoard.composition;
const TONES: StackTone[] = ["accent", "ink", "grey"];
const REST = "rest";
const HEIGHT = 220;

const keyOf = (index: number) => (index < TONES.length ? `t${index}` : REST);

// Three tiers get their own shade, and the tiers below share the lightest one, so the chart never needs more shades than a reader can tell apart
const seriesOf = (tiers: BoardState["tiers"]): StackSeries[] => [
	...tiers.slice(0, TONES.length).map((tier, index) => ({
		key: keyOf(index),
		label: tierName(tier, index),
		tone: TONES[index]!,
	})),
	...(tiers.length > TONES.length
		? [
				{
					key: REST,
					label: fill(COMPOSITION.lowerTiers, { number: TONES.length + 1 }),
					tone: "light" as const,
				},
			]
		: []),
];

const compositionOf = (
	state: BoardState,
	prospects: Map<number, BoardProspect>,
): StackedColumn[] => {
	const tierIndex = new Map(state.tiers.map((t, i) => [t.id, i]));
	const counts = new Map<string, Map<string, number>>();
	for (const entry of state.entries) {
		const pos = prospects.get(entry.pid)?.pos;
		if (pos === undefined) {
			continue;
		}
		const byTier = counts.get(pos) ?? new Map<string, number>();
		const key = keyOf(tierIndex.get(entry.tier) ?? 0);
		byTier.set(key, (byTier.get(key) ?? 0) + 1);
		counts.set(pos, byTier);
	}
	return POSITIONS.flatMap((pos) => {
		const byTier = counts.get(pos);
		return byTier
			? [
					{
						key: pos,
						label: pos,
						segments: [...byTier].map(([key, value]) => ({ key, value })),
					},
				]
			: [];
	});
};

// How deep the board is at each position and where its best tiers sit. Hidden while the board is empty
export const Composition = ({
	state,
	prospects,
}: {
	state: BoardState;
	prospects: Map<number, BoardProspect>;
}) =>
	state.entries.length === 0 ? null : (
		<Panel
			title={COMPOSITION.title}
			sub={fill(COMPOSITION.sub, { count: state.entries.length })}
		>
			<StackedColumns
				columns={compositionOf(state, prospects)}
				series={seriesOf(state.tiers)}
				format={String}
				yTitle={COMPOSITION.yTitle}
				height={HEIGHT}
				label={COMPOSITION.label}
			/>
		</Panel>
	);
