import { copy, fill } from "../../copy.ts";
import { useId, useState } from "react";
import {
	BarList,
	Key,
	KeyItem,
	Panel,
	SectionHeading,
	Stack,
	TextButton,
	Ticks,
	Tip,
	type BarRow,
} from "@fne/ui";
import {
	type FootballProfile,
	type ProfileRating,
	type ProfileRatingGroup,
	gradeLabel,
	rangeLabel,
} from "@fne/football";
import { gradeText, gradeTitle, rangeTitle } from "../../util/gradeText.ts";
import {
	KEY_IMPORTANCE,
	RATING_DOM,
	RATING_TICKS,
	ratingName,
} from "./Scouting.tsx";
import { sourceInKey, type EvidenceSource } from "./evidence.ts";
import { positionName } from "./labels.ts";
import { RangeTrack } from "../../components/domain/RangeTrack.tsx";

const S = copy.player.scouting;
const GROUP_NAMES: Partial<Record<string, string>> = S.groups;

const groupLabel = (name: string) => GROUP_NAMES[name] ?? name;

// Without a starter reference, as outside the position, there is no grade to give
const GradeCell = ({ rating }: { rating: ProfileRating }) => {
	if (rating.ref === undefined) {
		return null;
	}
	const grade = gradeLabel(rating, rating.ref);
	return (
		<Tip
			tip={fill(copy.players.shared.gradeTip, {
				grade: gradeTitle(grade),
				range: rangeTitle(rating.lo, rating.hi),
			})}
		>
			<b className="ds-grade">{gradeText(grade)}</b>
		</Tip>
	);
};

const RangeCell = ({ rating }: { rating: ProfileRating }) => (
	<span className="sw-range">
		<RangeTrack
			range={[rating.lo, rating.hi]}
			reference={rating.ref}
			domain={RATING_DOM}
		/>
		<span className="sw-range-text">{rangeLabel(rating)}</span>
	</span>
);

const ratingRow = (rating: ProfileRating): BarRow => ({
	key: rating.key,
	label: ratingName(rating.key),
	subject: rating.importance >= KEY_IMPORTANCE,
	bar: <RangeCell rating={rating} />,
	value: <GradeCell rating={rating} />,
});

// Under the bars only, so a spacer takes the place of the figures at their end
const Axis = () => (
	<span className="sw-range">
		<Ticks domain={RATING_DOM} values={RATING_TICKS} />
		<span className="sw-range-text" />
	</span>
);

const Columns = () => (
	<BarList
		label={S.attribute}
		rows={[]}
		head={{ label: S.attribute, bar: S.estimatedRange, value: S.vsStarter }}
	/>
);

const Group = ({
	group,
	axis,
}: {
	group: ProfileRatingGroup;
	axis: boolean;
}) => (
	<div>
		<SectionHeading>{groupLabel(group.name)}</SectionHeading>
		<BarList
			label={groupLabel(group.name)}
			rows={group.ratings.map(ratingRow)}
			scale={axis ? <Axis /> : undefined}
		/>
	</div>
);

// Attributes outside the position carry no starter reference, so they stay out of sight until asked for
const NonPosition = ({ ratings }: { ratings: ProfileRating[] }) => {
	const [open, setOpen] = useState(false);
	const id = useId();
	return (
		<div>
			<TextButton
				className="sw-toggle"
				aria-expanded={open}
				aria-controls={id}
				onClick={() => setOpen(!open)}
			>
				{fill(S.nonPosition, { count: ratings.length })}
			</TextButton>
			<div id={id}>
				{open ? (
					<BarList
						label={S.otherGroup}
						rows={ratings.map((r) => ratingRow({ ...r, ref: undefined }))}
						scale={<Axis />}
					/>
				) : null}
			</div>
		</div>
	);
};

const EvaluationKey = ({ source }: { source: EvidenceSource }) => (
	<Key>
		<KeyItem kind="band">
			<Tip tip={copy.grades.likelyTip}>
				{fill(S.keyRange, { source: sourceInKey(source) })}
			</Tip>
		</KeyItem>
		<KeyItem kind="tick">
			<Tip tip={copy.terms.starterAverage.tip}>{S.keyStarter}</Tip>
		</KeyItem>
		<span className="ds-key-item">
			<b className="ds-key-grade" aria-hidden="true">
				{S.keySample}
			</b>
			{S.keyAttribute}
		</span>
	</Key>
);

// The position's own attributes in groups, key ones in bold, with the rest of the 21 folded away
export const PositionEvaluation = ({
	profile,
	source,
	span,
}: {
	profile: FootballProfile;
	source: EvidenceSource;
	span?: 7;
}) => (
	<Panel
		title={fill(S.evaluationTitle, { position: positionName(profile.pos) })}
		span={span}
	>
		<Stack gap="md">
			<div className="sw-eval">
				<Stack gap="md">
					<Columns />
					{profile.ratingGroups.map((group, i) => (
						<Group
							key={group.name}
							group={group}
							axis={i === profile.ratingGroups.length - 1}
						/>
					))}
					{profile.otherRatings.length > 0 ? (
						<NonPosition ratings={profile.otherRatings} />
					) : null}
				</Stack>
			</div>
			<EvaluationKey source={source} />
		</Stack>
	</Panel>
);
