import { rangeFromTuple } from "@fne/kernel";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName } from "../../util/links.ts";
import {
	Button,
	Table,
	EmptyState,
	EntityHeader,
	Grid,
	KeyValues,
	Page,
	Panel,
	Select,
	usePages,
	type Column,
} from "@fne/ui";
import { PopText } from "../../components/PopText.tsx";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { useLocal } from "../../util/local.ts";
import { AbilityCell, RoleCell } from "../../components/ScoutedRange.tsx";
import { copy, fill } from "../../copy.ts";
import { useNewTeam } from "./useNewTeam.ts";
import {
	abilityOf,
	blockedReason,
	historyItems,
	lastSeasonText,
	optionLabel,
	sentenceCase,
	situationText,
	type Candidate,
	type NewTeamView,
	type TopPlayer,
} from "./model.ts";

const playerColumns = (
	showRatings: boolean,
	starterOvrs: NewTeamView["starterOvrs"],
): Column<TopPlayer>[] => [
	{
		key: "player",
		...copy.terms.player,
		align: "left",
		cell: (p) => (
			<PlayerCell pid={p.pid} name={fullName(p)} sub={[p.ratings.pos]} />
		),
	},
	{ key: "age", ...copy.terms.age, cell: (p) => p.age },
	...(showRatings
		? [
				{
					key: "ability",
					label: copy.terms.currentRole.label,
					cell: (p: TopPlayer) => (
						<RoleCell
							range={abilityOf(p)}
							starterOvr={starterOvrs[p.ratings.pos]}
						/>
					),
				},
			]
		: []),
];

// A team holds seven picks a season for several seasons, so the list opens on the nearest season only
const PICKS_PER_SEASON = 7;

const PicksPanel = ({ picks }: { picks: Candidate["draftPicks"] }) => {
	const { shown, pager } = usePages(picks, PICKS_PER_SEASON);
	return (
		<Panel title={copy.newTeam.upcomingPicks} span={6}>
			{picks.length === 0 ? (
				<EmptyState>{copy.newTeam.noPicks}</EmptyState>
			) : (
				<ul className="ds-list">
					{shown.map((dp, i) => (
						<li key={i}>
							<SafeHtml dirty={dp.desc} />
						</li>
					))}
				</ul>
			)}
			{pager}
		</Panel>
	);
};

const TeamPanels = ({ view, t }: { view: NewTeamView; t: Candidate }) => {
	const { challengeNoRatings, userTid } = useLocal([
		"challengeNoRatings",
		"userTid",
	]);
	const isNew = view.expansion && t.tid !== userTid;
	const teamItems = [
		{
			label: copy.newTeam.lastSeason,
			value: isNew ? copy.newTeam.newExpansion : lastSeasonText(t),
		},
		...(isNew || challengeNoRatings
			? []
			: [
					{
						label: copy.newTeam.teamRating,
						value: <AbilityCell range={rangeFromTuple(t.ovr, t.ovrRange)} />,
					},
				]),
		{ label: copy.newTeam.conference, value: view.confs[t.cid]?.name ?? "" },
		{
			label: copy.newTeam.market,
			value: (
				<PopText
					tid={t.tid}
					teams={view.teams}
					numActiveTeams={view.numActiveTeams}
				/>
			),
		},
	];
	return (
		<Grid>
			<Panel title={`${t.region} ${t.name}`} span={6}>
				<KeyValues items={teamItems} />
			</Panel>
			<Panel title={copy.newTeam.franchiseHistory} span={6}>
				<KeyValues items={historyItems(t.total)} />
				<KeyValues
					items={historyItems(t.user).map((item) => ({
						...item,
						label: fill(copy.newTeam.yourHistory, {
							label: item.label.toLowerCase(),
						}),
					}))}
				/>
			</Panel>
			<Panel title={copy.newTeam.topPlayers} span={6} flush>
				<Table
					columns={playerColumns(!challengeNoRatings, view.starterOvrs)}
					rows={t.players}
					rowKey={(p) => p.pid}
					dense
				/>
			</Panel>
			<PicksPanel picks={t.draftPicks} />
		</Grid>
	);
};

const Chooser = ({
	view,
	state,
}: {
	view: NewTeamView;
	state: ReturnType<typeof useNewTeam>;
}) => {
	const { userTid } = useLocal(["userTid"]);
	return (
		<form className="ds-cluster ds-gap-sm" onSubmit={state.submit}>
			<Select
				aria-label={copy.newTeam.teamLabel}
				value={state.tid}
				onChange={(event) =>
					state.setTid(Number.parseInt(event.currentTarget.value))
				}
			>
				{view.teams.map((t) => (
					<option key={t.tid} value={t.tid}>
						{optionLabel(t, view, userTid)}
					</option>
				))}
			</Select>
			<Button
				type="submit"
				variant="primary"
				disabled={state.tid === undefined || state.submitting}
			>
				{sentenceCase(state.submitText)}
			</Button>
		</form>
	);
};

// Where a fired, promoted or displaced GM picks the next job
const NewTeam = (view: NewTeamView) => {
	const situation = useLocal(["gameOver", "godMode", "phase", "userTid"]);
	const state = useNewTeam(view);
	useTitleBar({
		title: state.title,
		hideNewWindow: true,
		hideBar: true,
	});
	const blocked = blockedReason(view, situation);
	const t = view.teams.find((team) => team.tid === state.tid);
	return (
		<Page>
			<EntityHeader
				context={copy.newTeam.context}
				title={sentenceCase(state.title)}
				details={blocked ? undefined : [situationText(view, situation)]}
				actions={blocked ? undefined : <Chooser view={view} state={state} />}
			/>
			{blocked ? (
				<Panel>
					<EmptyState>{blocked}</EmptyState>
				</Panel>
			) : t ? (
				<TeamPanels view={view} t={t} />
			) : null}
		</Page>
	);
};

export default NewTeam;
