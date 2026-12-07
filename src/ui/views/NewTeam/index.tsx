import { rangeFromTuple } from "@fne/kernel";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName } from "../../util/links.ts";
import {
	Button,
	DecisionFlowLayout,
	Divider,
	EmptyState,
	KeyValues,
	SectionHeading,
	Stack,
	Table,
	TeamGrid,
	TeamHero,
	usePages,
	type Column,
	type DetailPair,
	type TeamSection,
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

const Picks = ({ picks }: { picks: Candidate["draftPicks"] }) => {
	const { shown, pager } = usePages(picks, PICKS_PER_SEASON);
	return (
		<Stack gap="sm">
			<SectionHeading>{copy.newTeam.upcomingPicks}</SectionHeading>
			{picks.length === 0 ? (
				<EmptyState>{copy.newTeam.noPicks}</EmptyState>
			) : (
				<Stack gap="xs">
					{shown.map((dp, i) => (
						<div key={i}>
							<SafeHtml dirty={dp.desc} />
						</div>
					))}
				</Stack>
			)}
			{pager}
		</Stack>
	);
};

const nameOf = (t: Candidate) => `${t.region} ${t.name}`;

const markOf = (t: Candidate) => ({
	abbrev: t.abbrev,
	imgURL: t.imgURL,
	imgURLSmall: t.imgURLSmall,
});

const sectionsOf = (view: NewTeamView, userTid: number): TeamSection[] =>
	view.confs
		.map((conf) => ({
			label: conf.name,
			teams: view.teams
				.filter((t) => t.cid === conf.cid)
				.map((t) => ({
					id: t.tid,
					name: optionLabel(t, view, userTid),
					mark: markOf(t),
				})),
		}))
		.filter(({ teams }) => teams.length > 0)
		.map(({ label, teams }) => ({ label, groups: [{ label: "", teams }] }));

const useHeroFacts = (view: NewTeamView, t: Candidate): DetailPair[] => {
	const { challengeNoRatings, userTid } = useLocal([
		"challengeNoRatings",
		"userTid",
	]);
	const isNew = view.expansion && t.tid !== userTid;
	return [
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
};

const History = ({ t }: { t: Candidate }) => (
	<Stack gap="sm">
		<SectionHeading>{copy.newTeam.franchiseHistory}</SectionHeading>
		<KeyValues items={historyItems(t.total)} />
		<KeyValues
			items={historyItems(t.user).map((item) => ({
				...item,
				label: fill(copy.newTeam.yourHistory, {
					label: item.label.toLowerCase(),
				}),
			}))}
		/>
	</Stack>
);

const TopPlayers = ({ view, t }: { view: NewTeamView; t: Candidate }) => {
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	return (
		<Stack gap="sm">
			<SectionHeading>{copy.newTeam.topPlayers}</SectionHeading>
			<Table
				columns={playerColumns(!challengeNoRatings, view.starterOvrs)}
				rows={t.players}
				rowKey={(p) => p.pid}
				dense
			/>
		</Stack>
	);
};

const TeamChoice = ({
	view,
	state,
	t,
}: {
	view: NewTeamView;
	state: ReturnType<typeof useNewTeam>;
	t: Candidate;
}) => {
	const { userTid } = useLocal(["userTid"]);
	const facts = useHeroFacts(view, t);
	return (
		<Stack gap="lg">
			<TeamHero team={markOf(t)} name={nameOf(t)} facts={facts} />
			<TeamGrid
				label={copy.newTeam.teamLabel}
				sections={sectionsOf(view, userTid)}
				value={t.tid}
				onChange={state.setTid}
			/>
			<Divider />
			<History t={t} />
			<TopPlayers view={view} t={t} />
			<Picks picks={t.draftPicks} />
		</Stack>
	);
};

const Submit = ({ state }: { state: ReturnType<typeof useNewTeam> }) => (
	<Button
		variant="primary"
		busy={state.submitting}
		disabled={state.tid === undefined}
		reason={copy.terms.unavailable.pickTeam}
		onClick={() => void state.submit()}
	>
		{sentenceCase(state.submitText)}
	</Button>
);

// Where a fired, promoted or displaced GM picks the next job, laid out like the team choice of a new league, with the history behind the pick below it
const NewTeam = (view: NewTeamView) => {
	const situation = useLocal(["gameOver", "godMode", "phase", "userTid"]);
	const state = useNewTeam(view);
	const blocked = blockedReason(view, situation);
	const t = view.teams.find((team) => team.tid === state.tid);
	return (
		<DecisionFlowLayout
			header={{
				title: sentenceCase(state.title),
				meta: blocked ? undefined : situationText(view, situation),
			}}
			actions={blocked || !t ? undefined : <Submit state={state} />}
		>
			{blocked ? (
				<EmptyState>{blocked}</EmptyState>
			) : t ? (
				<TeamChoice view={view} state={state} t={t} />
			) : null}
		</DecisionFlowLayout>
	);
};

export default NewTeam;
