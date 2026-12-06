import { Fragment } from "react";
import {
	Button,
	Cluster,
	GridColumn,
	Notice,
	Panel,
	SectionHeading,
	Stack,
	usePages,
} from "@fne/ui";
import type { View } from "@fne/contract";
import { StickyBottomButtons } from "../../components/StickyBottomButtons.tsx";
import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import TeamForm, { getNumTeamsByDid } from "./TeamForm.tsx";
import type { ManageTeam } from "./useManageTeamsState.ts";

const TEAMS_PER_PAGE = 50;
const FORM_COLUMNS = 4;

const getUniqueAbbrevsMessage = (teams: { abbrev: string }[]) => {
	const duplicates = [...Map.groupBy(teams, (t) => t.abbrev)]
		.map(([abbrev, group]) => ({ abbrev, count: group.length }))
		.filter(({ count }) => count > 1);

	if (duplicates.length === 0) {
		return undefined;
	}
	if (duplicates.length === 1) {
		const { abbrev, count } = duplicates[0]!;
		return richInline(copy.manageTeams.duplicateOne, {
			count,
			abbrev: <b>{abbrev}</b>,
		});
	}
	return richInline(copy.manageTeams.duplicateMany, {
		list: duplicates.map(({ abbrev, count }, i) => (
			<Fragment key={abbrev}>
				{i > 0 ? ", " : null}
				<b>{abbrev}</b> ({count})
			</Fragment>
		)),
	});
};

type Props = Pick<View<"manageTeams">, "confs" | "divs"> & {
	teams: ManageTeam[];
	godMode: boolean;
	disableStatus: boolean;
	saving: boolean;
	edit: (tid: number) => (field: string, value: string) => void;
	onSave: () => Promise<void>;
};

export const TeamsPanel = ({
	confs,
	divs,
	teams,
	godMode,
	disableStatus,
	saving,
	edit,
	onSave,
}: Props) => {
	const { shown, pager } = usePages(teams, TEAMS_PER_PAGE);
	const abbrevsMessage = getUniqueAbbrevsMessage(teams);
	const numTeamsByDid = getNumTeamsByDid(
		teams.filter((t) => !t.disabled).map((t) => t.did),
	);

	return (
		<GridColumn span={12}>
			<form
				onSubmit={async (e) => {
					e.preventDefault();
					await onSave();
				}}
			>
				<Panel title={copy.manageTeams.editTitle}>
					<Stack gap="lg">
						{shown.map((t) => (
							<Stack key={t.tid} gap="sm">
								<SectionHeading>{`${t.region} ${t.name}`}</SectionHeading>
								<TeamForm
									columns={FORM_COLUMNS}
									confs={confs}
									divs={divs}
									handleInputChange={(field, event) =>
										edit(t.tid)(field, event.target.value)
									}
									disablePop={!godMode}
									disableStatus={disableStatus}
									disableStadiumCapacity={!godMode}
									moveButton
									numTeamsByDid={numTeamsByDid}
									t={t}
								/>
							</Stack>
						))}
						{pager}
					</Stack>
				</Panel>
				<StickyBottomButtons>
					<Cluster>
						{abbrevsMessage ? (
							<Notice tone="danger">{abbrevsMessage}</Notice>
						) : null}
						<Button type="submit" variant="primary" disabled={saving}>
							{copy.manageTeams.update}
						</Button>
					</Cluster>
				</StickyBottomButtons>
			</form>
		</GridColumn>
	);
};
