import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { toolPage } from "../../components/ToolFrame.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { DataTable } from "../../components/DataTable/index.tsx";
import type { View } from "@fne/contract";
import { PHASE, TIME_BETWEEN_GAMES } from "../../../common/constants.ts";
import { groupByUnique } from "../../../common/utils.ts";
import { getTeamCols, SummaryTable } from "./SummaryTable.tsx";
import { RegenerateScheduleModal } from "./RegenerateScheduleModal.tsx";
import { buildRows } from "./buildRows.tsx";
import { buildScheduleByDay } from "./buildScheduleByDay.ts";
import { EditorButtons } from "./EditorButtons.tsx";
import { useScheduleEditor } from "./useScheduleEditorState.ts";
import type { ScheduleAction, ScheduleDay, Team as TeamType } from "./types.ts";
import type { Dispatch } from "react";

const Intro = ({ godMode }: { godMode: boolean }) => (
	<>
		<p>
			{richInline(copy.scheduleEditor.legend, {
				faded: (
					<span className="text-body-secondary">
						{copy.scheduleEditor.fadedText}
					</span>
				),
			})}
		</p>
		{!godMode ? (
			<div>
				<span className="alert alert-warning d-inline-block mb-0">
					{richInline(copy.scheduleEditor.godModeOnly, {
						link: (
							<a href={helpers.leagueUrl(["god_mode"])}>
								{copy.scheduleEditor.godMode}
							</a>
						),
					})}
				</span>
			</div>
		) : (
			<p className="mb-0">
				{copy.scheduleEditor.clickHint}
				{!window.mobile ? ` ${copy.scheduleEditor.middleClickHint}` : null}
			</p>
		)}
	</>
);

const getSortableRows = (
	scheduleByDay: ScheduleDay[],
	dispatch: Dispatch<ScheduleAction>,
) => ({
	disableRow: (index: number) => {
		if (!scheduleByDay[index]) {
			return true;
		}
		return Object.values(scheduleByDay[index].gamesByAwayTid).some(
			(game) => game.type === "completed",
		);
	},
	onChange: ({
		oldIndex,
		newIndex,
	}: {
		oldIndex: number;
		newIndex: number;
	}) => {
		dispatch({
			type: "dragDay",
			oldDay: oldIndex + 1,
			newDay: newIndex + 1,
		});
	},
	onSwap: (index1: number, index2: number) => {
		dispatch({
			type: "swapDays",
			day1: index1 + 1,
			day2: index2 + 1,
		});
	},
});

type TableProps = {
	schedule: View<"scheduleEditor">["schedule"];
	teams: View<"scheduleEditor">["teams"];
	godMode: boolean;
	userTid: number;
	maxDayAlreadyPlayed: number;
	showSummaryStatistics: boolean;
	onShowSummaryStatistics: () => void;
	dispatch: Dispatch<ScheduleAction>;
};

const SummarySection = ({
	showSummaryStatistics,
	onShowSummaryStatistics,
	schedule,
	teams,
	teamsByTid,
	userTid,
}: Pick<
	TableProps,
	| "showSummaryStatistics"
	| "onShowSummaryStatistics"
	| "schedule"
	| "teams"
	| "userTid"
> & { teamsByTid: Record<number, TeamType> }) =>
	showSummaryStatistics ? (
		<>
			<h2 className="mt-5">{copy.scheduleEditor.statisticsHeading}</h2>
			<p className="mb-0">{copy.scheduleEditor.statisticsHint}</p>
			<SummaryTable
				schedule={schedule}
				teams={teams}
				teamsByTid={teamsByTid}
				userTid={userTid}
			/>
		</>
	) : (
		<>
			<button className="btn btn-secondary" onClick={onShowSummaryStatistics}>
				{copy.scheduleEditor.showStatistics}
			</button>
		</>
	);

const ScheduleTable = (props: TableProps) => {
	const { schedule, teams, godMode, userTid, dispatch } = props;
	const scheduleByDay = buildScheduleByDay(schedule);
	const teamsByTid = groupByUnique(teams, "tid");

	const cols = [
		{
			desc: helpers.upperCaseFirstLetter(TIME_BETWEEN_GAMES),
			title: helpers.upperCaseFirstLetter(TIME_BETWEEN_GAMES[0]!),
		},
		...getTeamCols(teams, userTid),
	];

	const rows = buildRows({
		scheduleByDay,
		teams,
		teamsByTid,
		godMode,
		maxDayAlreadyPlayed: props.maxDayAlreadyPlayed,
		dispatch,
	});

	return (
		<>
			<DataTable
				className="text-center"
				clickable={false}
				cols={cols}
				defaultSort="disableSort"
				hideAllControls
				name="ScheduleEditor"
				rows={rows}
				sortableRows={
					godMode ? getSortableRows(scheduleByDay, dispatch) : undefined
				}
				stickyHeader
			/>

			<SummarySection {...props} teamsByTid={teamsByTid} />
		</>
	);
};

type Editor = ReturnType<typeof useScheduleEditor>;

const EditorFooter = ({
	props,
	editor,
}: {
	props: View<"scheduleEditor">;
	editor: Editor;
}) => {
	const { regen, dispatch } = editor;
	return (
		<>
			{editor.godMode ? (
				<EditorButtons
					{...props}
					phase={editor.phase}
					schedule={editor.schedule}
					saving={editor.saving}
					regenerated={regen.regenerated}
					dispatch={dispatch}
					onSaving={editor.setSaving}
					onSaved={() => {
						editor.setDirty(false);
					}}
					onRegenerate={() => {
						regen.setShowModal(true);
					}}
					onFileUpload={editor.handleFileUpload}
				/>
			) : null}
			<RegenerateScheduleModal
				show={regen.showModal}
				onCancel={() => {
					regen.setShowModal(false);
				}}
				onRegenerated={(schedule) => {
					regen.setRegenerated(true);
					dispatch({
						type: "resetSchedule",
						schedule,
						dirty: true,
					});
					regen.setShowModal(false);
				}}
			/>
		</>
	);
};

const ScheduleEditor = (props: View<"scheduleEditor">) => {
	useTitleBar({
		hideBar: true,
		title: copy.scheduleEditor.title,
	});
	const editor = useScheduleEditor(props);
	const { phase, godMode, showSummaryStatistics } = editor;

	if (phase !== PHASE.REGULAR_SEASON && phase !== PHASE.AFTER_TRADE_DEADLINE) {
		return <p>{copy.scheduleEditor.regularSeasonOnly}</p>;
	}

	return (
		<div>
			<Intro godMode={godMode} />
			<ScheduleTable
				schedule={editor.schedule}
				teams={props.teams}
				godMode={godMode}
				userTid={editor.userTid}
				maxDayAlreadyPlayed={props.maxDayAlreadyPlayed}
				showSummaryStatistics={showSummaryStatistics}
				onShowSummaryStatistics={editor.showSummary}
				dispatch={editor.dispatch}
			/>
			<EditorFooter props={props} editor={editor} />
		</div>
	);
};

export default toolPage(ScheduleEditor, {
	context: "Tools",
	title: copy.scheduleEditor.title,
});
