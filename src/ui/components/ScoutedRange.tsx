import type { Range } from "@fne/kernel";
import { copy, fill } from "../copy.ts";
import {
	ROLE_TIERS,
	rangeLabel,
	roleSpan,
	tierLevel,
	type RoleSpan,
} from "@fne/football";
import {
	rangeTitle,
	roleText,
	roleTitle,
	tierName,
} from "../util/gradeText.ts";
import { UNKNOWN_RATING_TEXT } from "../../common/ratingRange.ts";
import { TierTrack, Tip, Text } from "@fne/ui";
import { RangeTrack } from "./domain/RangeTrack.tsx";

export const UNKNOWN_POT_TITLE = copy.scouting.unknownPotentialTip;

export const UNKNOWN_ABILITY_TITLE = copy.scouting.unknownAbilityTip;

const ABILITY_DOMAIN = [0, 100] as const;

const RangeCell = ({ range }: { range: Range }) => (
	<Tip tip={rangeTitle(range.lo, range.hi)}>{rangeLabel(range)}</Tip>
);

const Unknown = ({ tip }: { tip: string }) => (
	<Tip tip={tip}>
		<Text tone="muted">{UNKNOWN_RATING_TEXT}</Text>
	</Tip>
);

// A team's rating as a bar and as text, the tick at a reference such as the league average
export const AbilityCell = ({
	range,
	reference,
}: {
	range: Range | undefined;
	reference?: number;
}) =>
	range === undefined ? (
		<Unknown tip={UNKNOWN_ABILITY_TITLE} />
	) : (
		<span className="ds-cell-range">
			<RangeTrack
				range={[range.lo, range.hi]}
				domain={ABILITY_DOMAIN}
				reference={reference}
			/>
			<RangeCell range={range} />
		</span>
	);

// A player is named by the role they would fill at the position, measured against the league's average starter there. The scouted numbers stay on the profile, behind a scouting report
export const RoleCell = ({
	range,
	starterOvr,
	unknownTip = UNKNOWN_ABILITY_TITLE,
}: {
	range: Range | undefined;
	starterOvr: number | undefined;
	unknownTip?: string;
}) => {
	const span =
		range && starterOvr !== undefined ? roleSpan(range, starterOvr) : undefined;
	return span ? (
		<Tip tip={roleTitle(span)}>{roleText(span)}</Tip>
	) : (
		<Unknown tip={unknownTip} />
	);
};

const TIER_ENDS = [
	copy.grades.tierScale.low,
	copy.grades.tierScale.high,
] as const;

// The seven tiers from fringe to elite, the scouts' range as a band and the most likely tier as a dot
export const RoleTrack = ({ span }: { span: RoleSpan }) => (
	<TierTrack
		steps={ROLE_TIERS.length}
		likely={tierLevel(span.likely)}
		range={[tierLevel(span.worst), tierLevel(span.best)]}
		ends={TIER_ENDS}
		label={fill(copy.grades.tierScale.label, {
			likely: tierName(span.likely),
			worst: tierName(span.worst),
			best: tierName(span.best),
		})}
	/>
);
