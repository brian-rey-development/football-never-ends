import { toolPage } from "../components/ToolFrame.tsx";
import { copy } from "../copy.ts";
import { richInline, type RichValues } from "../util/richText.tsx";
import type { LeagueUrlParts } from "@fne/contract";
import clsx from "clsx";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import { toWorker } from "../util/toWorker.ts";
import { DAILY_SCHEDULE } from "../../common/constants.ts";
import { useLocal } from "../util/local.ts";

const LINKS = copy.godMode.links;
const CARDS = copy.godMode.cards;

const link = (route: LeagueUrlParts, text: string) => (
	<a href={helpers.leagueUrl(route)}>{text}</a>
);

const Card = ({
	className,
	title,
	text,
	values,
}: {
	className: string;
	title: string;
	text: string;
	values: RichValues;
}) => (
	<div className={`card ${className}`}>
		<div className="card-body">
			<h3 className="card-title">{title}</h3>
			<p className="card-text">{richInline(text, values)}</p>
		</div>
	</div>
);

const GodMode = () => {
	const { godMode } = useLocal(["godMode"]);

	useTitleBar({
		hideBar: true,
		title: copy.godMode.title,
	});

	const handleGodModeToggle = async () => {
		const attrs: {
			godMode: boolean;
			godModeInPast?: true;
		} = { godMode: !godMode };

		if (attrs.godMode) {
			attrs.godModeInPast = true;
		}

		await toWorker("main", "updateGameAttributes", attrs);
	};
	return (
		<div style={{ maxWidth: 1100 }}>
			<p>
				{richInline(copy.godMode.intro, {
					purple: (
						<span className="god-mode god-mode-text">
							{copy.godMode.purple}
						</span>
					),
				})}
			</p>

			<p className="text-danger">
				{richInline(copy.godMode.achievementsWarning, {
					link: <a href="/achievements">{copy.godMode.achievementsLink}</a>,
				})}
			</p>

			<button
				className={clsx("btn btn-lg", godMode ? "btn-success" : "btn-god-mode")}
				onClick={handleGodModeToggle}
			>
				{godMode ? copy.godMode.disable : copy.godMode.enable}
			</button>

			<div className="card-group mt-3">
				<Card
					className="border-radius-bottom-sm-0"
					title={CARDS.advanced.title}
					text={CARDS.advanced.text}
					values={{
						settings: link(["settings"], LINKS.settings),
						dangerZone: link(["danger_zone"], LINKS.dangerZone),
					}}
				/>
				<Card
					className="border-radius-bottom-sm-0"
					title={CARDS.players.title}
					text={CARDS.players.text}
					values={{
						create: link(["customize_player"], LINKS.createPlayer),
						scouting: link(["draft_scouting"], LINKS.draftScouting),
						importExport: link(["export_players"], LINKS.importExportPlayers),
					}}
				/>
				<Card
					className="border-radius-bottom-sm-0"
					title={CARDS.teams.title}
					text={CARDS.teams.text}
					values={{
						manageTeams: link(["manage_teams"], LINKS.manageTeams),
						manageConfs: link(["manage_confs"], LINKS.manageConfs),
					}}
				/>
			</div>

			<div className="card-group">
				<Card
					className="border-top-sm-0 border-radius-top-sm-0"
					title={CARDS.otherTeams.title}
					text={CARDS.otherTeams.text}
					values={{
						switchTeam: link(["new_team"], LINKS.switchTeam),
						multiTeam: link(["multi_team_mode"], LINKS.multiTeam),
					}}
				/>
				<Card
					className="border-top-sm-0 border-radius-top-sm-0"
					title={CARDS.results.title}
					text={CARDS.results.text}
					values={{
						trade: link(["trade"], LINKS.trade),
						schedule: link(["schedule"], LINKS.schedule),
						dailySchedule: link(["daily_schedule"], DAILY_SCHEDULE),
					}}
				/>
				<Card
					className="border-top-sm-0 border-radius-top-sm-0"
					title={CARDS.edit.title}
					text={CARDS.edit.text}
					values={{
						awards: link(["edit_award_winners"], LINKS.editAwards),
						lottery: link(["draft_lottery"], LINKS.draftLottery),
						playoffs: link(["playoffs"], LINKS.playoffs),
					}}
				/>
			</div>
		</div>
	);
};

export default toolPage(GodMode, {
	context: "Tools",
	title: copy.godMode.title,
	details: [copy.godMode.details],
});
