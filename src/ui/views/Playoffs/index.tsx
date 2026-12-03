import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { useState } from "react";
import {
	Bracket,
	Button,
	Cluster,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	SectionHeading,
	Split,
	StatGrid,
	TeamLabel,
	type StatItem,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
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
import {
	championOf,
	currentRound,
	fieldSize,
	formatNote,
	roundName,
	userStatus,
	type PlayoffsView,
} from "./model.ts";

const goTo = (season: number) =>
	realtimeUpdate([], helpers.leagueUrl(["playoffs", season]));

const stageItem = (view: PlayoffsView): StatItem => {
	const champion = championOf(view);
	if (champion) {
		return { label: copy.playoffs.champion, value: champion.region };
	}
	return view.finalMatchups
		? {
				label: copy.playoffs.currentRound,
				value: roundName(view, currentRound(view)),
			}
		: {
				label: copy.playoffs.bracket,
				value: copy.playoffs.projected,
				note: copy.playoffs.projectedNote,
			};
};

const summaryItems = (view: PlayoffsView, userTid: number): StatItem[] => {
	const status = userStatus(view, userTid);
	const { teams } = fieldSize(view);
	return [
		stageItem(view),
		{
			label: copy.terms.yourTeam.label,
			value: status?.value ?? copy.playoffs.notInPlayoffs,
			note: status?.note,
		},
		{
			label: copy.playoffs.field,
			value: fill(copy.playoffs.fieldSize, { teams }),
			note: formatNote(view),
		},
	];
};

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

const Playoffs = (props: View<"playoffs">) => {
	useTitleBar({ title: copy.terms.playoffs.label, hideBar: true });
	const view = props as PlayoffsView;
	const { userTid } = useLocal(["userTid"]);
	const seeds = useSeedEditing(view);
	const ctx: BracketContext = { view, userTid, edit: seeds.edit };
	const hasBracket = view.series.length > 0;
	return (
		<Page>
			<EntityHeader
				context={fill(copy.playoffs.context, { season: view.season })}
				title={copy.terms.playoffs.label}
				actions={
					<Cluster>
						{view.canEdit ? (
							<EditActions
								editing={seeds.editing}
								onEdit={seeds.onEdit}
								onSave={() => void seeds.onSave()}
								onCancel={seeds.onCancel}
							/>
						) : null}
						<SeasonSelect value={view.season} onChange={(s) => void goTo(s)} />
					</Cluster>
				}
				summary={
					hasBracket ? (
						<StatGrid items={summaryItems(view, userTid)} size="sm" />
					) : null
				}
			/>
			{hasBracket ? (
				<Panel title={copy.playoffs.bracket}>
					<Bracket
						label={fill(copy.playoffs.bracketLabel, { season: view.season })}
						rounds={bracketRounds(ctx)}
						sides={sideNames(view)}
						champion={championLabel(view)}
					/>
				</Panel>
			) : (
				<NoPlayoffs view={view} />
			)}
			{view.playIns && hasBracket ? <PlayInPanel ctx={ctx} /> : null}
		</Page>
	);
};

export default Playoffs;
