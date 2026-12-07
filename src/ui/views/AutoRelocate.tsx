import { useState } from "react";
import type { View } from "@fne/contract";
import {
	Checkbox,
	Cluster,
	DecisionFlowLayout,
	SectionHeading,
	Stack,
	Text,
	TextLink,
} from "@fne/ui";
import { copy, fill } from "../copy.ts";
import { TeamLogoJerseyInfo } from "../components/TeamLogoJerseyInfo.tsx";
import { helpers } from "../util/helpers.ts";
import { richInline } from "../util/richText.tsx";
import { toWorker } from "../util/toWorker.ts";
import { useLeagueVote, VoteActions, VoteSection } from "./LeagueVote.tsx";

type Props = View<"autoRelocate">;
type Realign = NonNullable<Props["realignInfo"]>;
type Teams = Realign["current"][number][number];

type DivisionsProps = {
	realignInfo: Realign;
	realign: boolean;
	rebrand: boolean;
	newTeam: Props["newTeam"];
	currentTeam: Props["currentTeam"];
};

const nameOf = (
	team: Teams[number],
	{ newTeam, currentTeam, rebrand }: DivisionsProps,
) =>
	team.tid === newTeam.tid && !rebrand
		? `${team.region} ${currentTeam.name}`
		: `${team.region} ${team.name}`;

const wasInDivision = (team: Teams[number], previous: Teams | undefined) =>
	previous?.some((other) => other.tid === team.tid) ?? false;

const TeamName = ({
	team,
	moved,
	props,
}: {
	team: Teams[number];
	moved: boolean;
	props: DivisionsProps;
}) => {
	const name = nameOf(team, props);
	if (team.tid === props.newTeam.tid) {
		return <b>{name}</b>;
	}
	return (
		<span>
			{name}
			{moved ? <Text tone="sub"> {copy.autoRelocate.moved}</Text> : null}
		</span>
	);
};

const Divisions = (props: DivisionsProps) => {
	const { realignInfo, realign } = props;
	const conferences = realign ? realignInfo.realigned : realignInfo.current;
	return (
		<Stack gap="md">
			{conferences.map((conf, i) => (
				<Cluster key={i} gap="lg">
					{conf.map((div, j) => (
						<Stack key={j} gap="xs">
							{div.map((team) => (
								<TeamName
									key={team.tid}
									team={team}
									moved={
										realign && !wasInDivision(team, realignInfo.current[i]?.[j])
									}
									props={props}
								/>
							))}
						</Stack>
					))}
				</Cluster>
			))}
		</Stack>
	);
};

type OptionsProps = {
	rebrand: boolean;
	setRebrand: (rebrand: boolean) => void;
	realign: boolean;
	setRealign: (realign: boolean) => void;
	hasRealign: boolean;
	locked: boolean;
};

const Options = (props: OptionsProps) => (
	<>
		<SectionHeading>{copy.autoRelocate.options}</SectionHeading>
		<Stack gap="sm">
			<Checkbox
				label={copy.autoRelocate.rebrand}
				checked={props.rebrand}
				disabled={props.locked}
				onChange={props.setRebrand}
			/>
			{props.hasRealign ? (
				<Checkbox
					label={copy.autoRelocate.realign}
					checked={props.realign}
					disabled={props.locked}
					onChange={props.setRealign}
				/>
			) : null}
		</Stack>
	</>
);

const Proposal = ({
	currentTeam,
	newTeam,
	rebrand,
}: Pick<Props, "currentTeam" | "newTeam"> & { rebrand: boolean }) => (
	<Stack>
		<Text tone="sub" as="p">
			{richInline(copy.autoRelocate.wantsToMove, {
				team: (
					<TextLink
						href={helpers.leagueUrl([
							"roster",
							`${currentTeam.abbrev}_${currentTeam.tid}`,
						])}
					>
						{currentTeam.region} {currentTeam.name}
					</TextLink>
				),
				region: <b>{newTeam.region}</b>,
			})}
		</Text>
		<TeamLogoJerseyInfo
			brandedTeam={rebrand ? newTeam : currentTeam}
			selectedTeam={newTeam}
		/>
	</Stack>
);

const AutoRelocate = (props: Props) => {
	const { currentTeam, newTeam, realignInfo } = props;
	const [rebrand, setRebrand] = useState(props.autoRelocateRebrand);
	const [realign, setRealign] = useState(props.autoRelocateRealign);
	const vote = useLeagueVote(
		async ({ userVote, override }) =>
			await toWorker("main", "relocateVote", {
				override,
				realign,
				rebrandTeam: rebrand,
				userVote,
			}),
	);
	return (
		<DecisionFlowLayout
			header={{
				title: copy.autoRelocate.title,
				context: `${currentTeam.region} ${currentTeam.name}`,
			}}
			title={copy.autoRelocate.proposal}
			actions={
				<VoteActions
					vote={vote}
					yes={fill(copy.autoRelocate.moveTo, { region: newTeam.region })}
					no={fill(copy.autoRelocate.stayIn, { region: currentTeam.region })}
				/>
			}
		>
			<>
				<Proposal
					currentTeam={currentTeam}
					newTeam={newTeam}
					rebrand={rebrand}
				/>
				<Options
					rebrand={rebrand}
					setRebrand={setRebrand}
					realign={realign}
					setRealign={setRealign}
					hasRealign={realignInfo !== undefined}
					locked={vote.status.type !== "init"}
				/>
				{realignInfo ? (
					<>
						<SectionHeading>{copy.autoRelocate.divisionsAfter}</SectionHeading>
						<Divisions
							realignInfo={realignInfo}
							realign={realign}
							rebrand={rebrand}
							newTeam={newTeam}
							currentTeam={currentTeam}
						/>
					</>
				) : null}
				<VoteSection
					vote={vote}
					approved={copy.autoRelocate.approved}
					denied={copy.autoRelocate.denied}
				/>
			</>
		</DecisionFlowLayout>
	);
};

export default AutoRelocate;
