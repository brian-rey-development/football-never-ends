import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { useState } from "react";
import {
	Bracket,
	Button,
	Cluster,
	EmptyState,
	Metric,
	OverviewLayout,
	Panel,
	SectionHeading,
	Split,
	TeamLabel,
	type MetricRank,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";
import {
	bracketRounds,
	markOf,
	playInRounds,
	rosterHref,
	sideNames,
	type BracketContext,
} from "./bracket.tsx";
import { seedEditor, type TeamToEdit } from "./SeedEditor.tsx";
import { PathPanel, SeedsPanel } from "./Seeds.tsx";
import {
	championOf,
	currentRound,
	fieldSize,
	formatNote,
	roundName,
	seedRows,
	userStatus,
	type PlayoffsView,
	type SeedRow,
} from "./model.ts";

const goTo = (season: number) =>
	realtimeUpdate([], helpers.leagueUrl(["playoffs", season]));

const stageFigure = (view: PlayoffsView) => {
	const champion = championOf(view);
	if (champion) {
		return (
			<Metric
				key="stage"
				label={copy.playoffs.champion}
				value={champion.region}
			/>
		);
	}
	return view.finalMatchups ? (
		<Metric
			key="stage"
			label={copy.playoffs.currentRound}
			value={roundName(view, currentRound(view))}
		/>
	) : (
		<Metric
			key="stage"
			label={copy.playoffs.bracket}
			value={copy.playoffs.projected}
		/>
	);
};

const seedRank = (view: PlayoffsView, rows: SeedRow[], userTid: number) => {
	const mine = rows.find((row) => row.tid === userTid);
	if (!mine) {
		return undefined;
	}
	const field = view.playoffsByConf
		? rows.filter((row) => row.cid === mine.cid)
		: rows;
	const rank: MetricRank = {
		rank: mine.seed,
		count: field.length,
		group: copy.playoffs.seeds.group,
	};
	return rank;
};

const figures = (view: PlayoffsView, rows: SeedRow[], userTid: number) => [
	stageFigure(view),
	<Metric
		key="team"
		label={copy.terms.yourTeam.label}
		value={userStatus(view, userTid)?.value ?? copy.playoffs.notInPlayoffs}
		rank={seedRank(view, rows, userTid)}
	/>,
	<Metric
		key="field"
		label={copy.playoffs.field}
		value={fill(copy.playoffs.fieldSize, { teams: fieldSize(view).teams })}
	/>,
	<Metric
		key="format"
		label={copy.playoffs.formatLabel}
		value={formatNote(view)}
	/>,
];

const NoPlayoffs = ({ view }: { view: PlayoffsView }) => (
	<Panel title={copy.playoffs.bracket}>
		<EmptyState>
			{view.finalMatchups
				? copy.playoffs.noPlayoffsPlayed
				: richInline(copy.playoffs.noPlayoffsSetting, {
						link: (
							<a href={helpers.leagueUrl(["settings"])}>
								{copy.playoffs.leagueSettings}
							</a>
						),
					})}
		</EmptyState>
	</Panel>
);

const championLabel = (view: PlayoffsView) => {
	const champion = championOf(view);
	return champion ? (
		<TeamLabel
			team={markOf(champion)}
			name={champion.region}
			href={rosterHref(champion, view.season)}
		/>
	) : undefined;
};

const PlayInPanel = ({ ctx }: { ctx: BracketContext }) => {
	const playIns = ctx.view.playIns ?? [];
	const named = playIns.length > 1;
	return (
		<Panel title={copy.playoffs.playIn.title} meta={copy.playoffs.playIn.meta}>
			<Split>
				{playIns.map((playIn, i) => (
					<div key={i}>
						{named ? (
							<SectionHeading>
								{ctx.view.confNames[playIn[0].home.cid] ??
									fill(copy.playoffs.playIn.group, { number: i + 1 })}
							</SectionHeading>
						) : null}
						<Bracket
							label={copy.playoffs.playIn.title}
							layout="forward"
							rounds={playInRounds(playIn, i, ctx)}
						/>
					</div>
				))}
			</Split>
		</Panel>
	);
};

const EditActions = ({
	editing,
	onEdit,
	onSave,
	onCancel,
}: {
	editing: boolean;
	onEdit: () => void;
	onSave: () => void;
	onCancel: () => void;
}) =>
	editing ? (
		<Cluster>
			<Button onClick={onCancel}>{copy.buttons.cancel}</Button>
			<Button variant="primary" onClick={onSave}>
				{copy.playoffs.saveSeeds}
			</Button>
		</Cluster>
	) : (
		<Button onClick={onEdit}>{copy.playoffs.editSeeds}</Button>
	);

const useSeedEditing = (view: PlayoffsView) => {
	const [editing, setEditing] = useState(false);
	const [teams, setTeams] = useState<TeamToEdit[]>(view.teamsToEdit);
	const active = view.canEdit && editing;
	return {
		editing: active,
		edit: active ? seedEditor(view, teams, setTeams) : undefined,
		onEdit: () => setEditing(true),
		onSave: async () => {
			await toWorker("main", "updatePlayoffTeams", teams);
			setEditing(false);
		},
		onCancel: () => {
			setEditing(false);
			setTeams(view.teamsToEdit);
		},
	};
};

const BracketPanel = ({
	view,
	ctx,
}: {
	view: PlayoffsView;
	ctx: BracketContext;
}) => (
	<Panel
		title={copy.playoffs.bracket}
		sub={view.finalMatchups ? undefined : copy.playoffs.projectedNote}
	>
		<Bracket
			label={fill(copy.playoffs.bracketLabel, { season: view.season })}
			rounds={bracketRounds(ctx)}
			sides={sideNames(view)}
			champion={championLabel(view)}
		/>
	</Panel>
);

const Playoffs = (props: View<"playoffs">) => {
	const view = props as PlayoffsView;
	const { userTid } = useLocal(["userTid"]);
	const seeds = useSeedEditing(view);
	const ctx: BracketContext = { view, userTid, edit: seeds.edit };
	const hasBracket = view.series.length > 0;
	const rows = seedRows(view);
	return (
		<OverviewLayout
			header={{
				title: copy.terms.playoffs.label,
				context: fill(copy.playoffs.context, { season: view.season }),
				actions: (
					<Cluster>
						<SeasonSelect value={view.season} onChange={(s) => void goTo(s)} />
						{view.canEdit ? (
							<EditActions
								editing={seeds.editing}
								onEdit={seeds.onEdit}
								onSave={() => void seeds.onSave()}
								onCancel={seeds.onCancel}
							/>
						) : null}
					</Cluster>
				),
			}}
			figures={
				hasBracket ? (
					figures(view, rows, userTid)
				) : (
					<Metric
						label={copy.terms.playoffs.label}
						value={copy.playoffs.none}
					/>
				)
			}
			main={
				hasBracket ? (
					<SeedsPanel view={view} rows={rows} userTid={userTid} />
				) : (
					<NoPlayoffs view={view} />
				)
			}
			side={hasBracket ? <PathPanel view={view} userTid={userTid} /> : null}
		>
			{hasBracket ? <BracketPanel view={view} ctx={ctx} /> : null}
			{view.playIns && hasBracket ? <PlayInPanel ctx={ctx} /> : null}
		</OverviewLayout>
	);
};

export default Playoffs;
