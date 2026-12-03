import { pct } from "@fne/kernel";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { useState } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	EmptyState,
	EntityHeader,
	Heatmap,
	Page,
	Panel,
	Segmented,
	type HeatCell,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { SEASON_TYPES } from "../PlayerStats/model.ts";

type MatrixView = View<"headToHeadAll">;
type MatrixTeam = MatrixView["teams"][number];

const ALL_SEASONS = [
	{ value: "all" as const, label: copy.terms.allSeasons.label },
];
const EVEN = 0.5;

const goTo = (season: MatrixView["season"], type: MatrixView["type"]) =>
	navigateLeague(["head2head_all", season, type]);

const cellOf =
	(view: MatrixView, teams: MatrixTeam[]) =>
	(rowKey: string, colKey: string): HeatCell | undefined => {
		const row = teams.find((t) => String(t.tid) === rowKey);
		const col = teams.find((t) => String(t.tid) === colKey);
		const info = row && col && view.infoByTidByTid.get(row.tid)?.get(col.tid);
		if (!row || !col || row.tid === col.tid || !info) {
			return undefined;
		}
		return {
			value: info.winp,
			text: helpers.formatRecord(info),
			title: fill(copy.headToHeadAll.against, {
				team: row.abbrev,
				opponent: col.abbrev,
			}),
		};
	};

const rowsOf = (view: MatrixView, teams: MatrixTeam[], userTid: number) =>
	teams.map((t) => ({
		key: String(t.tid),
		subject: t.tid === userTid,
		label: (
			<a
				href={helpers.leagueUrl([
					"head2head",
					`${t.abbrev}_${t.tid}`,
					view.season,
					view.type,
				])}
			>
				{t.abbrev}
			</a>
		),
	}));

const colsOf = (teams: MatrixTeam[]) =>
	teams.map((t) => ({
		key: String(t.tid),
		label: <span title={`${t.region} ${t.name}`}>{t.abbrev}</span>,
	}));

// Every team's record against every other, read across a row
const HeadToHeadAll = (view: MatrixView) => {
	useTitleBar({
		title: copy.headToHeadAll.title,
		dropdown: {
			fields: [
				{
					key: "season",
					options: { type: "seasons", all: true },
					value: view.season,
				},
				{
					key: "type",
					options: dropdownOptions.playoffsCombined,
					value: view.type,
				},
			],
			view: "headToHeadAll",
		},
		hideBar: true,
	});
	const { userTid } = useLocal(["userTid"]);
	const [showInactive, setShowInactive] = useState(false);
	const hasInactive =
		view.season === "all" && view.teams.some((t) => t.disabled);
	const teams = showInactive
		? view.teams
		: view.teams.filter((t) => !t.disabled);
	return (
		<Page>
			<EntityHeader
				context={
					view.season === "all"
						? copy.terms.allSeasons.label
						: fill(copy.league.shared.seasonOf, { season: view.season })
				}
				title={copy.headToHeadAll.title}
				details={[copy.headToHeadAll.details]}
				actions={
					<>
						<Segmented
							label={copy.terms.games.label}
							items={SEASON_TYPES}
							value={view.type}
							onChange={(type) => goTo(view.season, type)}
						/>
						<SeasonSelect
							value={view.season}
							extra={ALL_SEASONS}
							onChange={(season) => goTo(season, view.type)}
						/>
					</>
				}
			/>
			<Panel
				title={copy.headToHeadAll.panelTitle}
				actions={
					hasInactive ? (
						<Button onClick={() => setShowInactive((show) => !show)}>
							{showInactive
								? copy.headToHeadAll.hideFormer
								: copy.headToHeadAll.showFormer}
						</Button>
					) : null
				}
			>
				{teams.length === 0 || view.infoByTidByTid.size === 0 ? (
					<EmptyState>
						{view.season === "all"
							? copy.headToHeadAll.noGames
							: copy.headToHeadAll.noGamesSeason}
					</EmptyState>
				) : (
					<Heatmap
						label={copy.headToHeadAll.label}
						rows={rowsOf(view, teams, userTid)}
						cols={colsOf(teams)}
						cell={cellOf(view, teams)}
						scale={{ kind: "diverging", center: EVEN, extent: EVEN }}
						format={pct}
						legend={copy.headToHeadAll.legend}
					/>
				)}
			</Panel>
		</Page>
	);
};

export default HeadToHeadAll;
