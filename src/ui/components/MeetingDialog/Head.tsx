import { Avatar } from "../domain/avatar/Avatar.tsx";
import type { ReactNode } from "react";
import type {
	MeetingCounterpart,
	RelationshipWord,
} from "../../../common/meetingsTypes.ts";
import { copy } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { metaLine } from "../../util/metaLine.ts";
import type { StaffMember } from "../../util/flatFace/fromFace.ts";
import { recordText } from "@fne/ui";

type Record3 = { won: number; lost: number; tied: number };

export type MeetingWho = {
	person: StaffMember;
	kind: MeetingCounterpart;
	colors?: [string, string, string];
	abbrev?: string;
	logo?: string;
	season: number;
	teamName?: string;
	record?: Record3;
};

const roleLine = (kind: MeetingCounterpart, teamName: string | undefined) =>
	metaLine(
		teamName
			? [copy.meetings.with[kind], teamName]
			: [copy.meetings.with[kind]],
	);

const Pair = ({ label, value }: { label: string; value: ReactNode }) => (
	<span className="st-meeting-fact">
		{label} <strong>{value}</strong>
	</span>
);

const RelationshipFact = ({ word }: { word: RelationshipWord }) => (
	<span className="st-meeting-fact">
		<span className="st-dot" aria-hidden="true" />
		{copy.meetings.headRelationship}{" "}
		<strong>{copy.staffTerms.relationship[word]}</strong>
	</span>
);

const HeadFacts = ({
	relationship,
	record,
}: {
	relationship: RelationshipWord | undefined;
	record: Record3 | undefined;
}) => (
	<p className="st-meeting-facts">
		{relationship ? <RelationshipFact word={relationship} /> : null}
		{record ? (
			<Pair
				label={copy.meetings.headRecord}
				value={recordText(record.won, record.lost, record.tied)}
			/>
		) : null}
	</p>
);

const Face = ({ who }: { who: MeetingWho }) => (
	<div className="st-person-face">
		<Avatar
			kind="staff"
			person={who.person}
			post={who.kind}
			colors={who.colors}
			abbrev={who.abbrev}
			logo={who.logo}
			season={who.season}
		/>
	</div>
);

type HeadProps = {
	who: MeetingWho;
	relationship?: RelationshipWord;
	quote?: string;
};

const Ident = ({ who, relationship, quote }: HeadProps) => (
	<div>
		<p className="st-person-name">{fullName(who.person)}</p>
		<p className="st-meta">{roleLine(who.kind, who.teamName)}</p>
		{quote ? (
			<blockquote className="st-quote">{`“${quote}”`}</blockquote>
		) : (
			<HeadFacts relationship={relationship} record={who.record} />
		)}
	</div>
);

// Who the meeting is with, under the dialog's title; after the meeting their answer takes the place of the facts
export const Head = (props: HeadProps) => (
	<header className="st-meeting-head">
		<h2 className="ds-dialog-title">
			{copy.meetings.meetWith[props.who.kind]}
		</h2>
		<div className="st-meeting-id">
			<Face who={props.who} />
			<Ident {...props} />
		</div>
	</header>
);
