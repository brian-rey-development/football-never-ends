import { Fragment, type Dispatch } from "react";
import type { Conf, Div } from "../../../../common/types/gameAttributes.ts";
import type { NewLeagueTeamWithoutRank } from "../../../../common/newLeagueTypes.ts";
import { copy } from "../../../copy.ts";
import {
	Button,
	Cluster,
	Divider,
	Grid,
	GridColumn,
	SectionHeading,
	Stack,
	TextButton,
} from "@fne/ui";
import { ItemControls } from "./ItemControls.tsx";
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
	<Cluster gap="md" spread>
		<SectionHeading>{conf.name}</SectionHeading>
		<Cluster gap="sm">
			<TextButton onClick={() => dispatch({ type: "addDiv", cid: conf.cid })}>
				{copy.customizeTeams.addDivision}
			</TextButton>
			<ItemControls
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
		</Cluster>
	</Cluster>
);

const DivisionColumns = ({
	confDivs,
	disableMoveUp,
	disableMoveDown,
	teams,
	...rest
}: Omit<ConferenceProps, "conf"> & { confDivs: Div[] }) => (
	<Grid>
		{confDivs.map((div, i) => (
			<GridColumn span={confDivs.length > 3 ? 3 : 4} key={div.did}>
				<Division
					{...rest}
					div={div}
					teams={teams.filter((t) => t.did === div.did)}
					disableMoveUp={i === 0 && disableMoveUp}
					disableMoveDown={i === rest.divs.length - 1 && disableMoveDown}
				/>
			</GridColumn>
		))}
	</Grid>
);

const Conference = (props: ConferenceProps) => {
	const { conf, divs, dispatch, ...rest } = props;
	const confDivs = divs.filter((div) => div.cid === conf.cid);

	return (
		<Stack gap="md">
			<ConferenceHeader {...props} confDivs={confDivs} />
			<DivisionColumns
				{...rest}
				divs={divs}
				dispatch={dispatch}
				confDivs={confDivs}
			/>
		</Stack>
	);
};

export const Conferences = (props: ConferencesProps) => {
	const { confs, dispatch } = props;

	return (
		<Stack gap="lg">
			{confs.map((conf, i) => (
				<Fragment key={conf.cid}>
					{i > 0 ? <Divider /> : null}
					<Conference
						{...props}
						conf={conf}
						disableMoveUp={i === 0}
						disableMoveDown={i === confs.length - 1}
					/>
				</Fragment>
			))}
			<Cluster>
				<Button onClick={() => dispatch({ type: "addConf" })}>
					{copy.customizeTeams.addConference}
				</Button>
			</Cluster>
		</Stack>
	);
};
