import { Button, Page, PageHeader, TextLink } from "@fne/ui";
import type { NonEmptyArray } from "@fne/kernel";
import type { View } from "@fne/contract";
import { PHASE } from "../../../common/constants.ts";
import type { Conf, Div } from "../../../common/types/gameAttributes.ts";
import { StickyBottomButtons } from "../../components/StickyBottomButtons.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richInline } from "../../util/richText.tsx";
import { Conferences } from "../NewLeague/CustomizeTeams/Conferences.tsx";
import { EditTeamModal } from "./EditTeamModal.tsx";
import { useManageConfsState } from "./useManageConfsState.ts";

const ManageConfs = (props: View<"manageConfs">) => {
	const state = useManageConfsState(props);
	const { confs, divs, teams, editTeam } = state;

	if (props.autoRelocate) {
		return (
			<Page>
				<PageHeader
					title={copy.manageConfs.title}
					meta={richInline(copy.manageConfs.relocationPending, {
						link: (
							<TextLink href={helpers.leagueUrl(["auto_relocate"])}>
								{copy.manageTeams.relocationVote}
							</TextLink>
						),
					})}
				/>
			</Page>
		);
	}

	return (
		<Page>
			<PageHeader
				title={copy.manageConfs.title}
				meta={
					props.actualPhase >= PHASE.PLAYOFFS
						? copy.manageTeams.nextSeasonWarning
						: undefined
				}
			/>

			<Conferences
				confs={confs}
				divs={divs}
				teams={teams}
				dispatch={state.dispatch}
				allowDeleteTeams={false}
				addTeam={undefined}
				editTeam={(tid) => {
					state.setEditTeam(teams.find((t) => t.tid === tid));
				}}
				abbrevsUsedMultipleTimes={state.abbrevsUsedMultipleTimes}
			/>

			<StickyBottomButtons>
				<Button
					variant="primary"
					onClick={state.save}
					busy={state.saving}
					disabled={confs.length === 0 || divs.length === 0}
					reason={copy.manageConfs.unavailable.empty}
				>
					{copy.manageConfs.save}
				</Button>
			</StickyBottomButtons>

			<EditTeamModal
				key={editTeam?.tid}
				t={editTeam}
				// Can never actually get down to 0 confs/divs through ManageConfs, but the reducer function is shared with CustomizeTeams where you can!
				confs={confs as NonEmptyArray<Conf>}
				divs={divs as NonEmptyArray<Div>}
				onSave={(t) => {
					state.dispatch({ type: "editTeam", t });
					state.setEditTeam(undefined);
				}}
				onCancel={() => state.setEditTeam(undefined)}
				teams={teams}
			/>
		</Page>
	);
};

export default ManageConfs;
