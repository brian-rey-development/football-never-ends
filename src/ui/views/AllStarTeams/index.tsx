import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { scoutedOvrCell } from "../../../common/ratingRange.ts";
import { useState } from "react";
import { DataTable } from "../../components/DataTable/index.tsx";
import { EntityHeader, Page } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { getCols } from "../../util/getCols.ts";
import type { View } from "@fne/contract";
import EditAllStars from "./EditAllStars.tsx";
import { wrappedPlayerNameLabels } from "../../components/PlayerNameLabels.tsx";
import type { DataTableRow } from "../../components/DataTable/index.tsx";
import { getField } from "../../../common/utils.ts";
import { useLocal } from "../../util/local.ts";

const PlayersTable = ({
	challengeNoRatings,
	name,
	players,
	season,
	stats,
	userTids,
}: {
	challengeNoRatings: boolean;
	name: string;
	players: View<"allStarTeams">["teams"][number];
	season: number;
	stats: readonly string[];
	userTids: number[];
}) => {
	const colNames = [
		"Name",
		"Team",
		"Age",
		"Ovr",
		...stats.map((stat) => `stat:${stat}`),
	];
	if (name !== "Remaining") {
		colNames.unshift("#");
	}
	const cols = getCols(colNames);

	const rows: DataTableRow<"player">[] = players
		// Filter everything, because `players` might have empty slots too due to deleted players
		.filter((p) => p !== undefined)
		.map((p, i) => {
			const data = [
				wrappedPlayerNameLabels({
					pid: p.pid,
					injury: p.injury,
					jerseyNumber: p.stats.jerseyNumber,
					pos: p.bestPos,
					defaultWatch: p.watch,
					legacyName: p.name,
					count: p.numAllStar,
				}),
				{
					value: (
						<a
							href={helpers.leagueUrl([
								"roster",
								`${p.abbrev}_${p.tid}`,
								season,
							])}
						>
							{p.abbrev}
						</a>
					),
					searchValue: p.abbrev,
					sortValue: p.abbrev,
				},
				p.age,
				!challengeNoRatings ? scoutedOvrCell(p.ratings) : null,
				...stats.map((stat) =>
					helpers.roundStat(getField(p.stats, stat) as number, stat),
				),
			];
			if (name !== "Remaining") {
				data.unshift(i + 1);
			}

			return {
				key: p.pid,
				metadata: {
					type: "player",
					pid: p.pid,
					season,
					playoffs: "regularSeason",
				},
				data,
				classNames: {
					"table-info": userTids.includes(p.tid),
				},
			};
		});

	return (
		<DataTable
			cols={cols}
			defaultSort={[0, "asc"]}
			name={`AllStarDraft:${name}`}
			rows={rows}
		/>
	);
};

const AllStarRosters = ({
	allPossiblePlayers,
	finalized,
	gid,
	nextGameIsAllStar,
	remaining,
	season,
	stats,
	teams,
	teamNames,
}: View<"allStarTeams">) => {
	const {
		challengeNoRatings,
		godMode,
		season: currentSeason,
		userTids,
	} = useLocal(["challengeNoRatings", "godMode", "season", "userTids"]);
	const isCurrentSeason = season === currentSeason;

	const [editing, setEditing] = useState(false);

	const numPlayers =
		teams[0].length +
		teams[1].length +
		remaining.filter((p) => p.injury.gamesRemaining <= 0).length;

	if (editing) {
		return (
			<EditAllStars
				allPossiblePlayers={allPossiblePlayers}
				initialSections={[
					{
						name: teamNames[0],
						players: teams[0],
						allowHealthy: true,
						allowInjured: false,
					},
					{
						name: teamNames[1],
						players: teams[1],
						allowHealthy: true,
						allowInjured: false,
					},
					{
						name: copy.allStarTeams.injured,
						players: remaining,
						allowHealthy: false,
						allowInjured: true,
					},
				]}
				onDone={() => {
					setEditing(false);
				}}
			/>
		);
	}

	return (
		<>
			<p>{fill(copy.allStarTeams.intro, { count: numPlayers })}</p>
			{nextGameIsAllStar ? (
				<p className="alert alert-primary d-inline-block">
					{richInline(copy.allStarTeams.watch, {
						link: (
							<a href={helpers.leagueUrl(["daily_schedule"])}>
								{copy.allStarTeams.watchLink}
							</a>
						),
					})}
				</p>
			) : null}
			{finalized && !nextGameIsAllStar && gid !== undefined ? (
				<p className="alert alert-primary d-inline-block">
					{richInline(copy.allStarTeams.over, {
						link: (
							<a href={helpers.leagueUrl(["game_log", "special", season, gid])}>
								{copy.allStarTeams.overLink}
							</a>
						),
					})}
				</p>
			) : null}
			{godMode && nextGameIsAllStar && isCurrentSeason ? (
				<div className="mb-3">
					<button
						className="btn btn-lg btn-god-mode"
						onClick={() => {
							setEditing(true);
						}}
					>
						{copy.allStarTeams.edit}
					</button>
				</div>
			) : null}
			<div className="row">
				<div className="col-sm-6 col-md-8">
					<div className="row">
						<div className="col-md-6">
							<h2>{teamNames[1]}</h2>
							<PlayersTable
								challengeNoRatings={challengeNoRatings}
								name="Team0"
								players={teams[1]}
								season={season}
								stats={stats}
								userTids={userTids}
							/>
						</div>
						<div className="col-md-6">
							<h2>{teamNames[0]}</h2>
							<PlayersTable
								challengeNoRatings={challengeNoRatings}
								name="Team1"
								players={teams[0]}
								season={season}
								stats={stats}
								userTids={userTids}
							/>
						</div>
					</div>
				</div>
				<div className="col-sm-6 col-md-4">
					<h2>{copy.allStarTeams.injured}</h2>
					<PlayersTable
						challengeNoRatings={challengeNoRatings}
						name="Remaining"
						players={remaining}
						season={season}
						stats={stats}
						userTids={userTids}
					/>
				</div>
			</div>
		</>
	);
};

const AllStars = (props: View<"allStarTeams">) => {
	useTitleBar({
		title: copy.allStarTeams.title,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: props.season },
			],
			view: "allStarTeams",
		},
		hideBar: true,
	});
	return (
		<Page>
			<EntityHeader
				context={fill(copy.allStarTeams.context, { season: props.season })}
				title={copy.allStarTeams.title}
				actions={
					<SeasonSelect
						value={props.season}
						onChange={(season) =>
							void realtimeUpdate(
								[],
								helpers.leagueUrl(["all_star", "teams", season]),
							)
						}
					/>
				}
			/>
			<div className="ds-tool">
				<AllStarRosters {...props} />
			</div>
		</Page>
	);
};

export default AllStars;
