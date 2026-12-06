import { Avatar } from "../domain/avatar/Avatar.tsx";
import type {
	MeetingCounterpart,
	RelationshipWord,
} from "../../../common/meetingsTypes.ts";
import { copy } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { metaLine } from "../../util/metaLine.ts";
import type { StaffMember } from "../../util/flatFace/fromFace.ts";
import {
	Cluster,
	Pairs,
	recordText,
	Stack,
	Text,
	type DetailPair,
} from "@fne/ui";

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

const factsOf = (
	relationship: RelationshipWord | undefined,
	record: Record3 | undefined,
): DetailPair[] => [
	...(relationship
		? [
				{
					label: copy.meetings.headRelationship,
					value: copy.staffTerms.relationship[relationship],
				},
			]
		: []),
	...(record
		? [
				{
					label: copy.meetings.headRecord,
					value: recordText(record.won, record.lost, record.tied),
				},
			]
		: []),
];

type HeadProps = {
	who: MeetingWho;
	relationship?: RelationshipWord;
	quote?: string;
};

const Detail = ({ who, relationship, quote }: HeadProps) => {
	if (quote) {
		return <blockquote>{`“${quote}”`}</blockquote>;
	}
	const facts = factsOf(relationship, who.record);
	return facts.length > 0 ? <Pairs rows={facts} /> : null;
};

// Who the meeting is with, under the dialog's title; after the meeting their answer takes the place of the facts
export const Head = (props: HeadProps) => {
	const { who } = props;
	return (
		<Cluster gap="md">
			<Avatar
				kind="staff"
				frame="lg"
				person={who.person}
				post={who.kind}
				colors={who.colors}
				abbrev={who.abbrev}
				logo={who.logo}
				season={who.season}
			/>
			<Stack gap="xs">
				<p>
					<strong>{fullName(who.person)}</strong>
				</p>
				<Text tone="sub" as="p">
					{roleLine(who.kind, who.teamName)}
				</Text>
				<Detail {...props} />
			</Stack>
		</Cluster>
	);
};
