import { type Range } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import {
	BarList,
	Divider,
	Key,
	KeyItem,
	Panel,
	SectionHeading,
	Segmented,
	Stack,
	StatGrid,
	Ticks,
	Tip,
	type BarRow,
	type Domain,
	type Span,
	type StatItem,
} from "@fne/ui";
import { useState } from "react";
import { getCols } from "../../util/getCols.ts";
import {
	type FootballProfile,
	type ProfileRating,
	type ProfileRatingGroup,
	GRADE_BANDS,
	gradeLabel,
	rangeLabel,
} from "@fne/football";
import {
	gapText,
	gradeText,
	gradeTitle,
	rangeTitle,
} from "../../util/gradeText.ts";
import { Radar } from "../../components/domain/Radar.tsx";
import { UNKNOWN_POT_TITLE } from "../../components/ScoutingReport.tsx";
import { RangeTrack } from "../../components/domain/RangeTrack.tsx";

export const RATING_DOM: Domain = [0, 100];
const RATING_MAX = 100;
const RADAR_HEIGHT = 380;
const RADAR_MIN_AXES = 5;
const RADAR_AXES = 6;
export const KEY_IMPORTANCE = 0.4;
export const RATING_TICKS = [0, 25, 50, 75, 100];
// The confidence bar is a third the width of a grade bar, where five labels run into each other
// The ends only: the bar is too short on a phone for a middle label beside them
const CONFIDENCE_TICKS = [0, 100];

type View = "grades" | "ranges";

export const ratingName = (key: string) =>
	getCols([`rating:${key}`])[0]?.desc ?? key;

// Without a starter reference there is no position-relative grade, so the range stands in
const ratingGrade = (rating: ProfileRating) =>
	rating.ref === undefined ? undefined : gradeLabel(rating, rating.ref);

const RatingValue = ({
	rating,
	view,
}: {
	rating: ProfileRating;
	view: View;
}) => {
	const grade = view === "grades" ? ratingGrade(rating) : undefined;
	const range = rangeTitle(rating.lo, rating.hi);
	return grade ? (
		<Tip
			tip={fill(copy.players.shared.gradeTip, {
				grade: gradeTitle(grade),
				range,
			})}
		>
			<b className="ds-grade">{gradeText(grade)}</b>
		</Tip>
	) : (
		<Tip tip={range}>{rangeLabel(rating)}</Tip>
	);
};

const ratingRow = (rating: ProfileRating, view: View): BarRow => ({
	key: rating.key,
	label: ratingName(rating.key),
	subject: rating.importance >= KEY_IMPORTANCE,
	bar: (
		<RangeTrack
			range={[rating.lo, rating.hi]}
			reference={rating.ref}
			domain={RATING_DOM}
		/>
	),
	value: <RatingValue rating={rating} view={view} />,
});

const ViewSwitch = ({
	view,
	setView,
}: {
	view: View;
	setView: (view: View) => void;
}) => (
	<Segmented
		label={copy.player.scouting.viewLabel}
		value={view}
		onChange={setView}
		items={[
			{ id: "grades", label: copy.player.scouting.grades },
			{ id: "ranges", label: copy.player.scouting.ranges },
		]}
	/>
);

// Best first, as people read grades, worded from the same floors the grading uses
const GradeScale = () => (
	<Key>
		<span className="ds-key-head">
			<Tip tip={copy.player.scouting.gradeScaleTip}>
				{copy.player.scouting.gradeScale}
			</Tip>
		</span>
		{GRADE_BANDS.map((band) => (
			<span key={band.grade} className="ds-key-item">
				<b className="ds-key-grade">{band.grade}</b> {gapText(band.gap)}
			</span>
		))}
	</Key>
);

const RatingKey = ({ view }: { view: View }) => (
	<Stack gap="xs">
		<Key>
			<KeyItem kind="band">
				<Tip tip={copy.grades.likelyTip}>{copy.terms.range.label}</Tip>
			</KeyItem>
			<KeyItem kind="tick">{copy.terms.starterAverage.label}</KeyItem>
			<span className="ds-key-item">
				<b className="ds-key-grade" aria-hidden="true">
					{copy.player.scouting.keySample}
				</b>
				{copy.player.scouting.keyAttribute}
			</span>
		</Key>
		{view === "grades" ? <GradeScale /> : null}
	</Stack>
);

const ColumnHeads = ({ view }: { view: View }) => (
	<BarList
		label={copy.player.scouting.attribute}
		rows={[]}
		head={{
			label: copy.player.scouting.attribute,
			bar: copy.player.scouting.estimatedRange,
			value:
				view === "grades"
					? copy.player.scouting.vsStarter
					: copy.terms.range.label,
		}}
	/>
);

const Group = ({
	group,
	view,
	last,
}: {
	group: ProfileRatingGroup;
	view: View;
	last: boolean;
}) => (
	<div>
		<SectionHeading>{group.name}</SectionHeading>
		<BarList
			label={group.name}
			rows={group.ratings.map((rating) => ratingRow(rating, view))}
			scale={
				last ? <Ticks domain={RATING_DOM} values={RATING_TICKS} /> : undefined
			}
		/>
	</div>
);

export const ScoutingProfile = ({
	groups,
	title,
	span,
}: {
	groups: ProfileRatingGroup[];
	title: string;
	span: Span;
}) => {
	const [view, setView] = useState<View>("grades");
	return (
		<Panel
			title={title}
			actions={<ViewSwitch view={view} setView={setView} />}
			span={span}
		>
			<Stack gap="md">
				<ColumnHeads view={view} />
				{groups.map((group, i) => (
					<Group
						key={group.name}
						group={group}
						view={view}
						last={i === groups.length - 1}
					/>
				))}
				<RatingKey view={view} />
			</Stack>
		</Panel>
	);
};

const allRatings = (profile: FootballProfile) => [
	...profile.ratingGroups.flatMap((group) => group.ratings),
	...profile.otherRatings,
];

const widest = (ratings: ProfileRating[]) =>
	ratings.reduce<ProfileRating | undefined>(
		(best, r) => (!best || r.hi - r.lo > best.hi - best.lo ? r : best),
		undefined,
	);

const evidenceText = (profile: FootballProfile) => {
	const seasons = profile.yearsInLeague;
	return countText(seasons, copy.players.shared.units.season);
};

// The league consensus sits behind your scouts' range on one track, so how much your scouting adds reads as the gap between the two bands
const confidenceRow = (
	label: string,
	mine: Range | undefined,
	market: Range,
): BarRow => ({
	key: label,
	label,
	note: fill(copy.player.header.consensusNote, { range: rangeLabel(market) }),
	bar: mine ? (
		<RangeTrack
			range={[mine.lo, mine.hi]}
			behind={[market.lo, market.hi]}
			domain={RATING_DOM}
		/>
	) : (
		<RangeTrack range={[market.lo, market.hi]} domain={RATING_DOM} muted />
	),
	value: mine ? (
		<b>{rangeLabel(mine)}</b>
	) : (
		<Tip tip={UNKNOWN_POT_TITLE}>{copy.scouting.notEvaluated}</Tip>
	),
});

const confidenceFacts = (profile: FootballProfile): StatItem[] => {
	const loosest = widest(allRatings(profile));
	return [
		{ label: copy.player.scouting.experience, value: evidenceText(profile) },
		...(loosest
			? [
					{
						label: copy.player.scouting.highestUncertainty,
						value: `${ratingName(loosest.key)}, ${rangeLabel(loosest)}`,
					},
				]
			: []),
	];
};

const ConfidenceKey = () => (
	<Key>
		<KeyItem kind="band">{copy.player.scouting.yourScouts}</KeyItem>
		<KeyItem kind="band" color="var(--mark-grey)">
			{copy.terms.scoutingConsensus.label}
		</KeyItem>
	</Key>
);

// Each range drawn on the full 0 to 100 scale, so how sure the scouts are reads as how narrow the band is
export const Confidence = ({
	profile,
	span,
}: {
	profile: FootballProfile;
	span?: Span;
}) => (
	<Panel
		title={copy.terms.scoutingConfidence.label}
		span={span}
		actions={<ConfidenceKey />}
	>
		<BarList
			label={copy.terms.scoutingConfidence.label}
			noteBelow
			head={{
				label: copy.player.scouting.confidenceHead.label,
				bar: copy.player.scouting.confidenceHead.bar,
				value: copy.player.scouting.confidenceHead.value,
			}}
			rows={[
				confidenceRow(
					copy.terms.ability.label,
					profile.ovr,
					profile.market.ovr,
				),
				confidenceRow(
					copy.terms.potential.label,
					profile.pot,
					profile.market.pot,
				),
			]}
			scale={<Ticks domain={RATING_DOM} values={CONFIDENCE_TICKS} />}
		/>
		<Divider />
		<StatGrid items={confidenceFacts(profile)} size="sm" columns={1} />
	</Panel>
);

// Ratings outside the position have no meaningful starter reference, so they show as plain ranges
export const fullReport = (profile: FootballProfile): ProfileRatingGroup[] =>
	profile.otherRatings.length > 0
		? [
				...profile.ratingGroups,
				{
					name: copy.player.scouting.otherGroup,
					ratings: profile.otherRatings.map((r) => ({ ...r, ref: undefined })),
				},
			]
		: profile.ratingGroups;

// The axes that weigh most in the position's rating, kept in group order so related skills sit next to each other
const radarAxes = (groups: ProfileRatingGroup[]) => {
	const ratings = groups.flatMap((group) => group.ratings);
	const chosen = new Set(
		ratings
			.toSorted((a, b) => b.importance - a.importance)
			.slice(0, RADAR_AXES)
			.map((rating) => rating.key),
	);
	return ratings
		.filter((rating) => chosen.has(rating.key))
		.map((rating) => ({
			key: rating.key,
			label: ratingName(rating.key),
			lo: rating.lo,
			hi: rating.hi,
			reference: rating.ref,
		}));
};

const ShapeKey = () => (
	<Key>
		<KeyItem kind="band">{copy.terms.range.label}</KeyItem>
		<KeyItem kind="dashed">{copy.terms.starterAverage.label}</KeyItem>
	</Key>
);

export const hasRatingShape = (profile: FootballProfile) =>
	radarAxes(profile.ratingGroups).length >= RADAR_MIN_AXES;

export const RatingShape = ({
	profile,
	span,
}: {
	profile: FootballProfile;
	span?: Span;
}) => (
	<Panel
		title={copy.player.scouting.starterComparison}
		span={span}
		actions={<ShapeKey />}
	>
		<Radar
			axes={radarAxes(profile.ratingGroups)}
			max={RATING_MAX}
			height={RADAR_HEIGHT}
			label={copy.player.scouting.starterComparison}
		/>
	</Panel>
);
