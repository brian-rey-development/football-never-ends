import type { Dispatch } from "react";
import type { Conf, Div } from "../../../../common/types/gameAttributes.ts";
import type { NewLeagueTeamWithoutRank } from "../../../../common/newLeagueTypes.ts";
import { copy } from "../../../copy.ts";
import { CardHeader } from "./CardHeader.tsx";
import { confirmDeleteConference } from "./confirmDeletes.ts";
import { Division, type AddTeam } from "./Division.tsx";
import type { Action } from "./reducer.ts";

type ConferencesProps = {
	allowDeleteTeams: boolean;
	confs: Conf[];
	divs: Div[];
	teams: NewLeagueTeamWithoutRank[];
	dispatch: Dispatch<Action>;
	addTeam: AddTeam;
	editTeam: (tid: number, did: number) => void;
	abbrevsUsedMultipleTimes: string[];
};

type ConferenceProps = ConferencesProps & {
	conf: Conf;
	disableMoveUp: boolean;
	disableMoveDown: boolean;
};

const ConferenceHeader = ({
	conf,
	confs,
	confDivs,
	allowDeleteTeams,
	dispatch,
	disableMoveUp,
	disableMoveDown,
}: Pick<
	ConferenceProps,
	| "conf"
	| "confs"
	| "allowDeleteTeams"
	| "dispatch"
	| "disableMoveUp"
	| "disableMoveDown"
> & { confDivs: Div[] }) => (
	<CardHeader
		name={conf.name}
		onDelete={() =>
			confirmDeleteConference({
				conf,
				confs,
				children: confDivs,
				allowDeleteTeams,
				dispatch,
			})
		}
		onMoveDown={() => {
			dispatch({ type: "moveConf", cid: conf.cid, direction: 1 });
		}}
		onMoveUp={() => {
			dispatch({ type: "moveConf", cid: conf.cid, direction: -1 });
		}}
		disableDelete={!allowDeleteTeams && confs.length === 1}
		disableMoveUp={disableMoveUp}
		disableMoveDown={disableMoveDown}
		onRename={(name: string) => {
			dispatch({ type: "renameConf", cid: conf.cid, name });
		}}
	/>
);

const DivisionColumns = ({
	confDivs,
	disableMoveUp,
	disableMoveDown,
	teams,
	...rest
}: Omit<ConferenceProps, "conf"> & { confDivs: Div[] }) => (
	<div className="row mx-0">
		{confDivs.map((div, i) => (
			<div className="col-sm-6 col-md-4" key={div.did}>
				<Division
					{...rest}
					div={div}
					teams={teams.filter((t) => t.did === div.did)}
					disableMoveUp={i === 0 && disableMoveUp}
					disableMoveDown={i === rest.divs.length - 1 && disableMoveDown}
				/>
			</div>
		))}
	</div>
);

const Conference = (props: ConferenceProps) => {
	const { conf, divs, dispatch, ...rest } = props;
	const confDivs = divs.filter((div) => div.cid === conf.cid);

	return (
		<div className="card mb-2">
			<ConferenceHeader {...props} confDivs={confDivs} />

			<DivisionColumns
				{...rest}
				divs={divs}
				dispatch={dispatch}
				confDivs={confDivs}
			/>

			<div className="card-body p-0 m-2 d-flex">
				<button
					className="btn btn-light-bordered ms-auto"
					onClick={() => {
						dispatch({ type: "addDiv", cid: conf.cid });
					}}
					style={{
						marginRight: 9,
					}}
				>
					{copy.customizeTeams.addDivision}
				</button>
			</div>
		</div>
	);
};

export const Conferences = (props: ConferencesProps) => {
	const { confs, dispatch } = props;

	return (
		<>
			{confs.map((conf, i) => (
				<Conference
					key={conf.cid}
					{...props}
					conf={conf}
					disableMoveUp={i === 0}
					disableMoveDown={i === confs.length - 1}
				/>
			))}
			<div className="mb-3 d-flex">
				<button
					className="btn btn-light-bordered ms-auto"
					onClick={() => {
						dispatch({ type: "addConf" });
					}}
					style={{
						marginRight: 18,
					}}
				>
					{copy.customizeTeams.addConference}
				</button>
			</div>
		</>
	);
};
