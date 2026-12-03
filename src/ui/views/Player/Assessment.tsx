import { type Range } from "@fne/kernel";
import { copy } from "../../copy.ts";
import { Key, KeyItem, Panel, SectionHeading, Tip } from "@fne/ui";
import { type FootballProfile, roleSpan } from "@fne/football";
import {
	RoleTrack,
	UNKNOWN_ABILITY_TITLE,
	UNKNOWN_POT_TITLE,
} from "../../components/ScoutedRange.tsx";
import { roleText, roleTitle } from "../../util/gradeText.ts";
import type { EvidenceSource } from "./evidence.ts";

const SCALE = copy.grades.tierScale;

const Row = ({
	title,
	range,
	starterOvr,
	unknownTip,
}: {
	title: string;
	range: Range | undefined;
	starterOvr: number | undefined;
	unknownTip: string;
}) => {
	const span =
		range && starterOvr !== undefined ? roleSpan(range, starterOvr) : undefined;
	return (
		<div className="sw-assessment-row">
			<div className="sw-assessment-head">
				<SectionHeading>{title}</SectionHeading>
				{span ? (
					<Tip tip={roleTitle(span)}>{roleText(span)}</Tip>
				) : (
					<Tip tip={unknownTip}>{copy.scouting.notEvaluated}</Tip>
				)}
			</div>
			{span ? <RoleTrack span={span} /> : null}
		</div>
	);
};

// Ability and projection on the personnel scale, each a most likely tier inside the range the scouts can't yet narrow. With no report of its own the organization reads the league's ranges
export const ScoutingAssessment = ({
	profile,
	source,
}: {
	profile: FootballProfile;
	source: EvidenceSource;
}) => {
	const ranges = source === "consensus" ? profile.market : profile;
	return (
		<Panel title={copy.player.scouting.assessment} span={12}>
			<div className="sw-assessment">
				<Row
					title={copy.terms.currentRole.label}
					range={ranges.ovr}
					starterOvr={profile.starterOvr}
					unknownTip={UNKNOWN_ABILITY_TITLE}
				/>
				<Row
					title={copy.terms.potentialRole.label}
					range={ranges.pot}
					starterOvr={profile.starterOvr}
					unknownTip={UNKNOWN_POT_TITLE}
				/>
			</div>
			<Key>
				<KeyItem kind="band">{SCALE.range}</KeyItem>
				<KeyItem kind="dot" color="var(--range-edge)">
					{SCALE.likely}
				</KeyItem>
			</Key>
		</Panel>
	);
};
