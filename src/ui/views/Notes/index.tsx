import { navigateLeague } from "../../util/links.ts";
import { helpers } from "../../util/helpers.ts";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import { toWorker } from "../../util/toWorker.ts";
import { getCols } from "../../util/getCols.ts";
import { EntityHeader, Page, Tabs } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { DataTable } from "../../components/DataTable/index.tsx";
import { MoreLinks } from "../../components/MoreLinks.tsx";
import { wrappedTeamLogoAndName } from "../../components/TeamLogoAndName.tsx";
import { wrappedTeamAbbrevLink } from "../../components/TeamAbbrevLink.tsx";
import type { View } from "@fne/contract";
import { wrappedNote } from "../Player/Note.tsx";
import { getDraftPicksColsAndRows } from "../DraftPicks/index.tsx";
import { getWatchListColsAndRows } from "./notesRows.tsx";
import { ActionButton } from "../../components/ActionButton.tsx";
import { useLocal } from "../../util/local.ts";
import { useAction } from "../../util/useAction.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { wrappedLink } from "../../components/wrappedLink.tsx";
import { wrappedActionCell } from "../../components/wrappedActionCell.ts";
import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";

const NotesTable = (props: View<"notes">) => {
	const { busy: clearing, run } = useAction();

	const {
		challengeNoRatings,
		draftType,
		phase,
		season: currentSeason,
		userTid,
	} = useLocal([
		"challengeNoRatings",
		"draftType",
		"phase",
		"season",
		"userTid",
	]);

	let infoText;
	let moreLinks;
	let cols;
	let rows;

	if (props.type === "draftPick") {
		const { draftPicks } = props;

		infoText = (
			<>
				{richInline(copy.notes.infoDraftPick, {
					link: (
						<a href={helpers.leagueUrl(["draft_picks"])}>
							{copy.notes.draftPicksLink}
						</a>
					),
				})}
			</>
		);

		moreLinks = <MoreLinks type="draft" page="notes" draftType={draftType} />;

		const output = getDraftPicksColsAndRows({
			challengeNoRatings,
			draftPicks,
			draftPicksOutgoing: [],
		});
		cols = [
			...output.cols,
			...getCols([""], {
				"": {
					noSearch: true,
					sortSequence: [],
				},
			}),
		];
		rows = output.rows;

		for (const row of rows) {
			row.data.push(
				wrappedActionCell(
					<button
						className="btn btn-danger"
						onClick={async () => {
							await toWorker("main", "setNote", {
								type: "draftPick",
								dpid: Number(row.key),
								editedNote: "",
							});
						}}
					>
						{copy.buttons.delete}
					</button>,
				),
			);
		}
	} else if (props.type === "game") {
		const { games } = props;

		infoText = (
			<>
				{richInline(copy.notes.infoGame, {
					link: (
						<a href={helpers.leagueUrl(["game_log"])}>
							{copy.notes.boxScoreLink}
						</a>
					),
				})}
			</>
		);

		cols = getCols(
			["Season", "Playoffs", "Home", "Away", "Score", "Note", ""],
			{
				Note: {
					width: "100%",
				},
				"": {
					noSearch: true,
					sortSequence: [],
				},
			},
		);

		rows = games.map((game) => {
			return {
				key: game.gid,
				data: [
					game.season,
					game.playoffs
						? {
								value: <span className="glyphicon glyphicon-ok" />,
								searchValue: 1,
								sortValue: 1,
							}
						: null,
					{
						...wrappedTeamAbbrevLink({
							tid: game.home.tid,
							abbrev: game.home.abbrev,
							season: game.season,
						}),
						classNames: game.winner === 0 ? "table-success" : undefined,
					},
					{
						...wrappedTeamAbbrevLink({
							tid: game.away.tid,
							abbrev: game.away.abbrev,
							season: game.season,
						}),
						classNames: game.winner === 1 ? "table-success" : undefined,
					},
					wrappedLink(
						helpers.leagueUrl([
							"game_log",
							`${game.home.abbrev}_${game.home.tid}`,
							game.season,
							game.gid,
						]),
						game.score,
					),
					wrappedNote({
						note: game.note,
						info: {
							type: "game",
							gid: game.gid,
						},
					}),
					wrappedActionCell(
						<button
							className="btn btn-danger"
							onClick={async () => {
								await toWorker("main", "setNote", {
									type: "game",
									gid: game.gid,
									editedNote: "",
								});
							}}
						>
							{copy.buttons.delete}
						</button>,
					),
				],
			};
		});
	} else if (props.type === "player") {
		infoText = copy.notes.infoPlayer;

		moreLinks = <MoreLinks type="playerNotes" page="notes" />;

		const { collegePlayers, players, playoffs, statType, stats } = props;

		const output = getWatchListColsAndRows({
			challengeNoRatings,
			collegePlayers,
			currentSeason,
			editableNote: true,
			phase,
			players,
			playoffs,
			statType,
			stats,
		});

		cols = [
			...output.cols,
			...getCols([""], {
				"": {
					noSearch: true,
					sortSequence: [],
				},
			}),
		];
		rows = output.rows;

		for (const row of rows) {
			row.data.push(
				wrappedActionCell(
					<button
						className="btn btn-danger"
						onClick={async () => {
							await toWorker("main", "setNote", {
								type: "player",
								pid: Number(row.key),
								editedNote: "",
							});
						}}
					>
						{copy.buttons.delete}
					</button>,
				),
			);
		}
	} else if (props.type === "teamSeason") {
		const { teams, ties, otl, usePts } = props;

		infoText = (
			<>
				{richInline(copy.notes.infoTeamSeason, {
					link: (
						<a href={helpers.leagueUrl(["roster"])}>{copy.notes.rosterLink}</a>
					),
				})}
			</>
		);

		moreLinks = <MoreLinks type="league" page="notes" />;

		const colNames = ["Team", "Season", "W", "L"];
		if (otl) {
			colNames.push("OTL");
		}
		if (ties) {
			colNames.push("T");
		}
		if (usePts) {
			colNames.push("PTS", "PTS%");
		} else {
			colNames.push("%");
		}
		colNames.push("Playoffs", "Note", "");

		cols = getCols(colNames, {
			Note: {
				width: "100%",
			},
			"": {
				noSearch: true,
				sortSequence: [],
			},
		});

		rows = teams.map((t) => {
			return {
				key: JSON.stringify([t.tid, t.season]),
				data: [
					wrappedTeamLogoAndName(
						{
							tid: t.tid,
							seasonAttrs: t,
						},
						helpers.leagueUrl(["roster", `${t.abbrev}_${t.tid}`, t.season]),
					),
					t.season,
					t.won,
					t.lost,
					...(otl ? [t.otl] : []),
					...(ties ? [t.tied] : []),
					...(usePts
						? [Math.round(t.pts), helpers.roundWinp(t.ptsPct)]
						: [helpers.roundWinp(t.winp)]),
					{
						value: (
							<a
								href={helpers.leagueUrl([
									t.playoffRoundsWon >= 0 ? "playoffs" : "standings",
									t.season,
								])}
							>
								{t.roundsWonText}
							</a>
						),
						sortValue: t.playoffRoundsWon,
						searchValue: t.roundsWonText,
					},
					wrappedNote({
						note: t.note,
						info: {
							type: "teamSeason",
							tid: t.tid,
							season: t.season,
						},
					}),
					wrappedActionCell(
						<button
							className="btn btn-danger"
							onClick={async () => {
								await toWorker("main", "setNote", {
									type: "teamSeason",
									tid: t.tid,
									season: t.season,
									editedNote: "",
								});
							}}
						>
							{copy.buttons.delete}
						</button>,
					),
				],
				classNames: {
					"table-info": t.tid === userTid,
				},
			};
		});
	} else {
		throw new Error("Should never happen");
	}

	const typeName = copy.notes.typeNames[props.type];

	return (
		<>
			{moreLinks}

			<p>{infoText}</p>

			{rows.length > 0 ? (
				<>
					<ActionButton
						className="mb-3"
						onClick={() =>
							run(async () => {
								const undoKey = await toWorker(
									"main",
									"clearNotes",
									props.type,
								);

								showUndoNotification({
									undoKey,
									title: fill(copy.notes.cleared, { type: typeName }),
								});
							})
						}
						processing={clearing}
						variant="danger"
					>
						{fill(copy.notes.clear, { type: typeName })}
					</ActionButton>

					<DataTable
						className="align-top-all"
						cols={cols}
						defaultSort={[0, "asc"]}
						name={`Notes${props.type}`}
						pagination
						rows={rows}
					/>
				</>
			) : null}
		</>
	);
};

const NOTE_TYPES: { id: View<"notes">["type"]; label: string }[] = [
	{ id: "draftPick", label: copy.notes.tabs.draftPick },
	{ id: "game", label: copy.notes.tabs.game },
	{ id: "player", label: copy.terms.players.label },
	{ id: "teamSeason", label: copy.terms.teams.label },
];

const Notes = (props: View<"notes">) => {
	useTitleBar({
		title: copy.notes.title,
		dropdown: {
			fields: [
				{ key: "type", options: dropdownOptions.notesType, value: props.type },
			],
			view: "notes",
		},
		hideBar: true,
	});
	return (
		<Page>
			<EntityHeader
				title={copy.notes.title}
				details={[copy.notes.details]}
				tabs={
					<Tabs
						label={copy.notes.noteType}
						items={NOTE_TYPES}
						value={props.type}
						onChange={(type) => navigateLeague(["notes", type])}
					/>
				}
			/>
			<div className="ds-tool">
				<NotesTable {...props} />
			</div>
		</Page>
	);
};

export default Notes;
