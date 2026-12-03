import type { Dispatch } from "react";
import type { Conf, Div } from "../../../../common/types/gameAttributes.ts";
import type { NewLeagueTeamWithoutRank } from "../../../../common/newLeagueTypes.ts";
import { copy } from "../../../copy.ts";
import { CardHeader } from "./CardHeader.tsx";
import { DeleteButton, EditButton, PlayersButton } from "./CardButtons.tsx";
import { confirmDeleteDivision } from "./confirmDeletes.ts";
import type { Action } from "./reducer.ts";

export type AddTeam = ((did: number) => void) | undefined;

const AddTeamButton = ({
	addTeam,
	did,
}: {
	addTeam: (did: number) => void;
	did: number;
}) => {
	return (
		<div className="d-flex p-0 m-2 justify-content-end">
			<button
				className="btn btn-light-bordered"
				onClick={() => {
					addTeam(did);
				}}
			>
				{copy.customizeTeams.addTeam}
			</button>
		</div>
	);
};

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
}) => (
	<li className="list-group-item d-flex px-2">
		<div className="me-auto">
			{t.season !== undefined ? (
				<span className="text-body-secondary">{t.season} </span>
			) : null}
			{t.region} {t.name}{" "}
			<span
				className={
					abbrevsUsedMultipleTimes.includes(t.abbrev)
						? "text-danger"
						: undefined
				}
			>
				({t.abbrev})
			</span>
		</div>
		{t.players ? (
			<PlayersButton players={t.players} usePlayers={t.usePlayers} />
		) : null}
		<EditButton
			onClick={() => {
				editTeam(t.tid, t.did);
			}}
		/>
		{allowDeleteTeams ? (
			<DeleteButton
				onClick={() => {
					dispatch({ type: "deleteTeam", tid: t.tid });
				}}
			/>
		) : null}
	</li>
);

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
	<CardHeader
		alignButtonsRight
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
);

export const Division = (props: DivisionProps) => {
	const {
		allowDeleteTeams,
		div,
		teams,
		dispatch,
		addTeam,
		editTeam,
		abbrevsUsedMultipleTimes,
	} = props;

	return (
		<div className="card mt-3">
			<DivisionHeader {...props} />

			<ul className="list-group list-group-flush">
				{teams.map((t) => (
					<TeamRow
						key={t.tid}
						t={t}
						allowDeleteTeams={allowDeleteTeams}
						dispatch={dispatch}
						editTeam={editTeam}
						abbrevsUsedMultipleTimes={abbrevsUsedMultipleTimes}
					/>
				))}
			</ul>

			{addTeam ? <AddTeamButton addTeam={addTeam} did={div.did} /> : null}
		</div>
	);
};
