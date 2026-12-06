import type { Dispatch } from "react";
import type { Conf, Div } from "../../../../common/types/gameAttributes.ts";
import type { NewLeagueTeamWithoutRank } from "../../../../common/newLeagueTypes.ts";
import { Cluster, Stack, Text, TextButton, VisuallyHidden } from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
import { ItemControls } from "./ItemControls.tsx";
import { DeleteButton, EditButton, PlayersButton } from "./CardButtons.tsx";
import { confirmDeleteDivision } from "./confirmDeletes.ts";
import type { Action } from "./reducer.ts";

export type AddTeam = ((did: number) => void) | undefined;

const TeamName = ({
	t,
	duplicate,
}: {
	t: NewLeagueTeamWithoutRank;
	duplicate: boolean;
}) => (
	<span>
		{t.season !== undefined ? <Text tone="muted">{t.season} </Text> : null}
		{t.region} {t.name}{" "}
		{duplicate ? (
			<Text tone="worse" title={copy.customizeTeams.duplicateAbbrev}>
				({t.abbrev})
				<VisuallyHidden>{copy.customizeTeams.duplicateAbbrev}</VisuallyHidden>
			</Text>
		) : (
			<>({t.abbrev})</>
		)}
	</span>
);

const TeamRow = ({
	t,
	allowDeleteTeams,
	dispatch,
	editTeam,
	abbrevsUsedMultipleTimes,
}: {
	t: NewLeagueTeamWithoutRank;
	allowDeleteTeams: boolean;
	dispatch: Dispatch<Action>;
	editTeam: (tid: number, did: number) => void;
	abbrevsUsedMultipleTimes: string[];
}) => {
	const name = `${t.region} ${t.name}`;
	return (
		<Cluster gap="sm" spread nowrap>
			<TeamName t={t} duplicate={abbrevsUsedMultipleTimes.includes(t.abbrev)} />
			<Cluster gap="xs" nowrap>
				{t.players ? (
					<PlayersButton
						name={name}
						players={t.players}
						usePlayers={t.usePlayers}
					/>
				) : null}
				<EditButton name={name} onClick={() => editTeam(t.tid, t.did)} />
				{allowDeleteTeams ? (
					<DeleteButton
						name={name}
						onClick={() => dispatch({ type: "deleteTeam", tid: t.tid })}
					/>
				) : null}
			</Cluster>
		</Cluster>
	);
};

type DivisionProps = {
	allowDeleteTeams: boolean;
	div: Div;
	divs: Div[];
	confs: Conf[];
	teams: NewLeagueTeamWithoutRank[];
	dispatch: Dispatch<Action>;
	disableMoveUp: boolean;
	disableMoveDown: boolean;
	addTeam: AddTeam;
	editTeam: (tid: number, did: number) => void;
	abbrevsUsedMultipleTimes: string[];
};

const DivisionHeader = ({
	allowDeleteTeams,
	div,
	divs,
	confs,
	teams,
	dispatch,
	disableMoveUp,
	disableMoveDown,
}: DivisionProps) => (
	<Cluster gap="sm" spread>
		<b>{div.name}</b>
		<ItemControls
			name={div.name}
			onDelete={() =>
				confirmDeleteDivision({
					div,
					divs,
					confs,
					teams,
					allowDeleteTeams,
					dispatch,
				})
			}
			onMoveDown={() => {
				dispatch({ type: "moveDiv", did: div.did, direction: 1 });
			}}
			onMoveUp={() => {
				dispatch({ type: "moveDiv", did: div.did, direction: -1 });
			}}
			onRename={(name: string) => {
				dispatch({ type: "renameDiv", did: div.did, name });
			}}
			disableDelete={!allowDeleteTeams && divs.length === 1}
			disableMoveUp={disableMoveUp}
			disableMoveDown={disableMoveDown}
		/>
	</Cluster>
);

export const Division = (props: DivisionProps) => {
	const { div, teams, addTeam } = props;

	return (
		<Stack gap="sm">
			<DivisionHeader {...props} />
			<Text tone="sub" as="div">
				{teams.length === 1
					? copy.customizeTeams.teamCountOne
					: fill(copy.customizeTeams.teamCount, { n: teams.length })}
			</Text>
			{teams.map((t) => (
				<TeamRow
					key={t.tid}
					t={t}
					allowDeleteTeams={props.allowDeleteTeams}
					dispatch={props.dispatch}
					editTeam={props.editTeam}
					abbrevsUsedMultipleTimes={props.abbrevsUsedMultipleTimes}
				/>
			))}
			{addTeam ? (
				<Cluster>
					<TextButton onClick={() => addTeam(div.did)}>
						{copy.customizeTeams.addTeam}
					</TextButton>
				</Cluster>
			) : null}
		</Stack>
	);
};
