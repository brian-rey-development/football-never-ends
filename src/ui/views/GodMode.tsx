import type { ReactNode } from "react";
import type { LeagueUrlParts } from "@fne/contract";
import {
	Button,
	DecisionFlowLayout,
	Notice,
	SectionHeading,
	Stack,
	Table,
	TextLink,
	type Column,
} from "@fne/ui";
import { DAILY_SCHEDULE } from "../../common/constants.ts";
import { copy, fill } from "../copy.ts";
import { confirmConsequence, leagueName } from "../util/confirmConsequence.tsx";
import { helpers } from "../util/helpers.ts";
import { useLocal } from "../util/local.ts";
import { richInline } from "../util/richText.tsx";
import { toWorker } from "../util/toWorker.ts";

const T = copy.godMode;
const LINKS = T.links;

type Tool = { route: LeagueUrlParts; label: string };
type Unlock = { area: string; changes: string; tools: Tool[] };

const UNLOCKS: Unlock[] = [
	{
		...T.areas.settings,
		tools: [
			{ route: ["settings"], label: LINKS.settings },
			{ route: ["danger_zone"], label: LINKS.dangerZone },
		],
	},
	{
		...T.areas.players,
		tools: [
			{ route: ["customize_player"], label: LINKS.createPlayer },
			{ route: ["draft_scouting"], label: LINKS.draftScouting },
			{ route: ["export_players"], label: LINKS.importExportPlayers },
		],
	},
	{
		...T.areas.teams,
		tools: [
			{ route: ["manage_teams"], label: LINKS.manageTeams },
			{ route: ["manage_confs"], label: LINKS.manageConfs },
		],
	},
	{
		...T.areas.control,
		tools: [
			{ route: ["new_team"], label: LINKS.switchTeam },
			{ route: ["multi_team_mode"], label: LINKS.multiTeam },
		],
	},
	{
		...T.areas.results,
		tools: [
			{ route: ["trade"], label: LINKS.trade },
			{ route: ["schedule"], label: LINKS.schedule },
			{ route: ["daily_schedule"], label: DAILY_SCHEDULE },
		],
	},
	{
		...T.areas.edit,
		tools: [
			{ route: ["edit_award_winners"], label: LINKS.editAwards },
			{ route: ["draft_lottery"], label: LINKS.draftLottery },
			{ route: ["playoffs"], label: LINKS.playoffs },
		],
	},
];

const COLUMNS: Column<Unlock>[] = [
	{
		key: "area",
		label: T.columns.area,
		align: "left",
		cell: (row) => row.area,
	},
	{
		key: "changes",
		label: T.columns.changes,
		align: "left",
		fill: true,
		wrap: true,
		cell: (row) => row.changes,
	},
	{
		key: "tools",
		label: T.columns.tools,
		align: "left",
		wrap: true,
		cell: (row) => (
			<Stack gap="xs">
				{row.tools.map((tool) => (
					<TextLink key={tool.label} href={helpers.leagueUrl(tool.route)}>
						{tool.label}
					</TextLink>
				))}
			</Stack>
		),
	},
];

const setGodMode = (godMode: boolean) =>
	toWorker("main", "updateGameAttributes", {
		godMode,
		...(godMode ? { godModeInPast: true } : {}),
	});

const toggle = async (godMode: boolean) => {
	if (godMode) {
		await setGodMode(false);
		return;
	}
	const confirmed = await confirmConsequence({
		title: fill(T.confirm.title, { league: leagueName() }),
		consequences: T.confirm.lines,
		confirmLabel: T.enable,
	});
	if (confirmed) {
		await setGodMode(true);
	}
};

const Warning = (): ReactNode => (
	<Notice tone="warning">
		{richInline(T.achievementsWarning, {
			link: <TextLink href="/achievements">{T.achievementsLink}</TextLink>,
		})}
	</Notice>
);

const GodMode = () => {
	const { godMode } = useLocal(["godMode"]);
	return (
		<DecisionFlowLayout
			header={{
				title: T.title,
				meta: T.details,
				facts: [{ label: T.status, value: godMode ? T.enabled : T.disabled }],
			}}
			actions={
				<Button
					variant={godMode ? "secondary" : "primary"}
					onClick={() => void toggle(godMode)}
				>
					{godMode ? T.disable : T.enable}
				</Button>
			}
		>
			<Stack gap="lg">
				<Warning />
				<Stack gap="sm">
					<SectionHeading>{T.unlocks}</SectionHeading>
					<Table
						columns={COLUMNS}
						rows={UNLOCKS}
						rowKey={(row) => row.area}
						dense
					/>
				</Stack>
			</Stack>
		</DecisionFlowLayout>
	);
};

export default GodMode;
