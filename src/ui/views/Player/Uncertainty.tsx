import { type Range } from "@fne/kernel";
import { copy } from "../../copy.ts";
import {
	BarList,
	Key,
	KeyItem,
	Panel,
	SectionHeading,
	Stack,
	Ticks,
	Tip,
	type BarRow,
} from "@fne/ui";
import { type FootballProfile, rangeLabel } from "@fne/football";
import { UNKNOWN_POT_TITLE } from "../../components/ScoutingReport.tsx";
import { RATING_DOM } from "./Scouting.tsx";
import { sourceName, type EvidenceSource } from "./evidence.ts";
import { RangeTrack } from "../../components/domain/RangeTrack.tsx";

const S = copy.player.scouting;

// Each bar is about a third of the panel, where five labels run into each other
const UNCERTAINTY_TICKS = [0, 50, 100];

const at = (value: number) => ({ left: `${value}%` });

const EmptyTrack = ({ benchmark }: { benchmark: number | undefined }) => (
	<span className="sw-empty" role="img" aria-label={S.noInternalReport}>
		<i />
		{benchmark === undefined ? null : <em style={at(benchmark)} />}
	</span>
);

const consensusRow = (
	key: string,
	market: Range,
	benchmark: number | undefined,
): BarRow => ({
	key: `${key}-consensus`,
	label: sourceName("consensus"),
	bar: (
		<RangeTrack
			range={[market.lo, market.hi]}
			reference={benchmark}
			domain={RATING_DOM}
			muted
		/>
	),
	value: rangeLabel(market),
});

const missing = (text: string, tip?: string) => (
	<span className="sw-muted">{tip ? <Tip tip={tip}>{text}</Tip> : text}</span>
);

// Own evidence shows as a range, or as an empty track when the department has filed nothing
const internalRow = (
	key: string,
	mine: Range | undefined,
	benchmark: number | undefined,
	source: EvidenceSource,
): BarRow => {
	const label = S.departmentRow;
	if (source === "consensus") {
		return {
			key: `${key}-internal`,
			label,
			bar: <EmptyTrack benchmark={benchmark} />,
			value: missing(S.noInternalReport),
		};
	}
	return {
		key: `${key}-internal`,
		label,
		bar: mine ? (
			<RangeTrack
				range={[mine.lo, mine.hi]}
				reference={benchmark}
				domain={RATING_DOM}
			/>
		) : (
			<EmptyTrack benchmark={benchmark} />
		),
		value: mine
			? rangeLabel(mine)
			: missing(copy.scouting.notEvaluated, UNKNOWN_POT_TITLE),
	};
};

const Measure = ({
	id,
	title,
	market,
	mine,
	benchmark,
	source,
	axis,
}: {
	id: string;
	title: string;
	market: Range;
	mine: Range | undefined;
	benchmark: number | undefined;
	source: EvidenceSource;
	axis: boolean;
}) => (
	<div>
		<SectionHeading>{title}</SectionHeading>
		<BarList
			label={title}
			rows={[
				consensusRow(id, market, benchmark),
				internalRow(id, mine, benchmark, source),
			]}
			scale={
				axis ? (
					<Ticks domain={RATING_DOM} values={UNCERTAINTY_TICKS} />
				) : undefined
			}
		/>
	</div>
);

const UncertaintyKey = () => (
	<Key>
		<KeyItem kind="band">{S.source.internal}</KeyItem>
		<KeyItem kind="band" color="var(--mark-grey)">
			{S.source.consensus}
		</KeyItem>
		<KeyItem kind="tick">
			<Tip tip={copy.terms.starterAverage.tip}>{S.keyStarter}</Tip>
		</KeyItem>
	</Key>
);

// The bar width is the uncertainty: each range on the same 0 to 100 scale, the league's read above the department's, with the average starter as a line through both
export const EvaluationUncertainty = ({
	profile,
	source,
}: {
	profile: FootballProfile;
	source: EvidenceSource;
}) => (
	<Panel
		title={copy.terms.scoutingConfidence.label}
		tip={copy.terms.scoutingConfidence.tip}
	>
		<div className="sw-uncertainty">
			<Stack gap="md">
				<Measure
					id="ovr"
					title={S.estimatedCurrentAbility}
					market={profile.market.ovr}
					mine={profile.ovr}
					benchmark={profile.starterOvr}
					source={source}
					axis={false}
				/>
				<Measure
					id="pot"
					title={S.estimatedPotential}
					market={profile.market.pot}
					mine={profile.pot}
					benchmark={profile.starterOvr}
					source={source}
					axis
				/>
				<UncertaintyKey />
			</Stack>
		</div>
	</Panel>
);
