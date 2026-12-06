import type { LeagueUrlParts } from "@fne/contract";
import {
	Button,
	Grid,
	Notice,
	Page,
	PageHeader,
	Panel,
	Stack,
	TextLink,
} from "@fne/ui";
import { DAILY_SCHEDULE } from "../../common/constants.ts";
import { copy } from "../copy.ts";
import { helpers } from "../util/helpers.ts";
import { useLocal } from "../util/local.ts";
import { richInline, type RichValues } from "../util/richText.tsx";
import { toWorker } from "../util/toWorker.ts";

const LINKS = copy.godMode.links;
const CARDS = copy.godMode.cards;

const link = (route: LeagueUrlParts, text: string) => (
	<TextLink href={helpers.leagueUrl(route)}>{text}</TextLink>
);

const CARD_SPAN = 4;

const GuideCard = ({
	title,
	text,
	values,
}: {
	title: string;
	text: string;
	values: RichValues;
}) => (
	<Panel title={title} span={CARD_SPAN}>
		<p>{richInline(text, values)}</p>
	</Panel>
);

const toggleGodMode = async (godMode: boolean) => {
	const next = !godMode;
	await toWorker("main", "updateGameAttributes", {
		godMode: next,
		...(next ? { godModeInPast: true } : {}),
	});
};

const StatusPanel = ({ godMode }: { godMode: boolean }) => (
	<Panel
		title={copy.godMode.status}
		meta={godMode ? copy.godMode.enabled : copy.godMode.disabled}
		span={12}
	>
		<Stack>
			<p>{copy.godMode.intro}</p>
			<Notice tone="warning">
				{richInline(copy.godMode.achievementsWarning, {
					link: (
						<TextLink href="/achievements">
							{copy.godMode.achievementsLink}
						</TextLink>
					),
				})}
			</Notice>
			<div>
				<Button
					variant={godMode ? "secondary" : "primary"}
					onClick={() => toggleGodMode(godMode)}
				>
					{godMode ? copy.godMode.disable : copy.godMode.enable}
				</Button>
			</div>
		</Stack>
	</Panel>
);

const Guides = () => (
	<>
		<GuideCard
			title={CARDS.advanced.title}
			text={CARDS.advanced.text}
			values={{
				settings: link(["settings"], LINKS.settings),
				dangerZone: link(["danger_zone"], LINKS.dangerZone),
			}}
		/>
		<GuideCard
			title={CARDS.players.title}
			text={CARDS.players.text}
			values={{
				create: link(["customize_player"], LINKS.createPlayer),
				scouting: link(["draft_scouting"], LINKS.draftScouting),
				importExport: link(["export_players"], LINKS.importExportPlayers),
			}}
		/>
		<GuideCard
			title={CARDS.teams.title}
			text={CARDS.teams.text}
			values={{
				manageTeams: link(["manage_teams"], LINKS.manageTeams),
				manageConfs: link(["manage_confs"], LINKS.manageConfs),
			}}
		/>
		<GuideCard
			title={CARDS.otherTeams.title}
			text={CARDS.otherTeams.text}
			values={{
				switchTeam: link(["new_team"], LINKS.switchTeam),
				multiTeam: link(["multi_team_mode"], LINKS.multiTeam),
			}}
		/>
		<GuideCard
			title={CARDS.results.title}
			text={CARDS.results.text}
			values={{
				trade: link(["trade"], LINKS.trade),
				schedule: link(["schedule"], LINKS.schedule),
				dailySchedule: link(["daily_schedule"], DAILY_SCHEDULE),
			}}
		/>
		<GuideCard
			title={CARDS.edit.title}
			text={CARDS.edit.text}
			values={{
				awards: link(["edit_award_winners"], LINKS.editAwards),
				lottery: link(["draft_lottery"], LINKS.draftLottery),
				playoffs: link(["playoffs"], LINKS.playoffs),
			}}
		/>
	</>
);

const GodMode = () => {
	const { godMode } = useLocal(["godMode"]);
	return (
		<Page>
			<PageHeader title={copy.godMode.title} meta={copy.godMode.details} />
			<Grid>
				<StatusPanel godMode={godMode} />
				<Guides />
			</Grid>
		</Page>
	);
};

export default GodMode;
