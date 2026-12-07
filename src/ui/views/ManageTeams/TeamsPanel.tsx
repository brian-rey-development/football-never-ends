import { Fragment } from "react";
import { Button, Cluster, Notice, Panel, Table, usePages } from "@fne/ui";
import type { View } from "@fne/contract";
import { StickyBottomButtons } from "../../components/StickyBottomButtons.tsx";
import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { teamColumns } from "./columns.tsx";
import type { ManageTeam } from "./useManageTeamsState.ts";

const TEAMS_PER_PAGE = 50;

const matches = (t: ManageTeam, query: string) =>
	`${t.region} ${t.name} ${t.abbrev}`
		.toLowerCase()
		.includes(query.trim().toLowerCase());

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
	query: string;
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
	query,
	godMode,
	disableStatus,
	saving,
	edit,
	onSave,
}: Props) => {
	const visible = teams.filter((t) => matches(t, query));
	const { shown, pager } = usePages(visible, TEAMS_PER_PAGE, query, "teams");
	const abbrevsMessage = getUniqueAbbrevsMessage(teams);

	const columns = teamColumns({
		confs,
		divs,
		godMode,
		disableStatus,
		edit,
	});

	return (
		<>
			<form
				onSubmit={async (e) => {
					e.preventDefault();
					await onSave();
				}}
			>
				<Panel flush>
					<Table dense columns={columns} rows={shown} rowKey={(t) => t.tid} />
					{pager}
				</Panel>
				<StickyBottomButtons>
					<Cluster>
						{abbrevsMessage ? (
							<Notice tone="danger">{abbrevsMessage}</Notice>
						) : null}
						<Button type="submit" variant="primary" busy={saving}>
							{copy.manageTeams.update}
						</Button>
					</Cluster>
				</StickyBottomButtons>
			</form>
		</>
	);
};
