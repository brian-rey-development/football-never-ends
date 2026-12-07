import type { View } from "@fne/contract";
import {
	Button,
	EmptyState,
	ExplorerLayout,
	FilterBar,
	Panel,
	Table,
	Text,
} from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import { groupByUnique } from "../../../common/utils.ts";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richInline } from "../../util/richText.tsx";
import { scheduleColumns, specialLabel } from "./columns.tsx";
import { SaveButton, ScheduleActions } from "./EditorActions.tsx";
import { RegenerateScheduleModal } from "./RegenerateScheduleModal.tsx";
import { buildScheduleByDay } from "./buildScheduleByDay.ts";
import { hasPlayedGame, reorderAction } from "./reorderDays.ts";
import { SummaryTable } from "./SummaryTable.tsx";
import { useScheduleEditor } from "./useScheduleEditorState.ts";
import type { ScheduleDay } from "./types.ts";

type Props = View<"scheduleEditor">;
type Editor = ReturnType<typeof useScheduleEditor>;

const Hint = ({ godMode }: { godMode: boolean }) =>
	godMode ? (
		<Text tone="sub" as="p">
			{copy.scheduleEditor.clickHint}
			{window.mobile ? null : ` ${copy.scheduleEditor.middleClickHint}`}
		</Text>
	) : (
		<Text tone="alert" as="p">
			{richInline(copy.scheduleEditor.godModeOnly, {
				link: (
					<a href={helpers.leagueUrl(["god_mode"])}>
						{copy.scheduleEditor.godMode}
					</a>
				),
			})}
		</Text>
	);

const actionProps = (props: Props, editor: Editor) => ({
	...props,
	phase: editor.phase,
	schedule: editor.schedule,
	saving: editor.saving,
	regenerated: editor.regen.regenerated,
	dispatch: editor.dispatch,
	onSaving: editor.setSaving,
	onSaved: () => editor.setDirty(false),
	onRegenerate: () => editor.regen.setShowModal(true),
	onFileUpload: editor.handleFileUpload,
});

const SchedulePanel = ({ props, editor }: { props: Props; editor: Editor }) => {
	const { godMode, dispatch } = editor;
	const days = buildScheduleByDay(editor.schedule);
	const columns = scheduleColumns({
		teams: props.teams,
		teamsByTid: groupByUnique(props.teams, "tid"),
		userTid: editor.userTid,
		godMode,
		maxDayAlreadyPlayed: props.maxDayAlreadyPlayed,
		dispatch,
	});
	const reorder = {
		onReorder: (next: ScheduleDay[]) => {
			const action = reorderAction(days, next);
			if (action) {
				dispatch(action);
			}
		},
		handleLabel: (row: ScheduleDay) =>
			fill(copy.scheduleEditor.moveDay, { day: row.day }),
		canMove: (row: ScheduleDay) => !hasPlayedGame(row),
	};
	return (
		<Panel title={copy.scheduleEditor.scheduleTitle} flush>
			<Hint godMode={godMode} />
			<Table
				columns={columns}
				rows={days}
				rowKey={(row) => row.day}
				reorder={godMode ? reorder : undefined}
				fullWidth={(row) => specialLabel(row.special)}
				dense
				scroll
			/>
		</Panel>
	);
};

const StatisticsPanel = ({
	props,
	editor,
}: {
	props: Props;
	editor: Editor;
}) => (
	<Panel
		title={copy.scheduleEditor.statisticsHeading}
		sub={copy.scheduleEditor.statisticsHint}
		flush={editor.showSummaryStatistics}
	>
		{editor.showSummaryStatistics ? (
			<SummaryTable
				schedule={editor.schedule}
				teams={props.teams}
				teamsByTid={groupByUnique(props.teams, "tid")}
				userTid={editor.userTid}
			/>
		) : (
			<Button onClick={editor.showSummary}>
				{copy.scheduleEditor.showStatistics}
			</Button>
		)}
	</Panel>
);

const Legend = () =>
	richInline(copy.scheduleEditor.legend, {
		bold: <strong>{copy.scheduleEditor.legendBold}</strong>,
	});

const isEditablePhase = (phase: Editor["phase"]) =>
	phase === PHASE.REGULAR_SEASON || phase === PHASE.AFTER_TRADE_DEADLINE;

// Explorer, because the schedule is a grid as wide as the league: the whole editing toolbar sits under the header over one full-width table, with the statistics under it. A centered form would cut the grid off
const ScheduleEditor = (props: Props) => {
	const editor = useScheduleEditor(props);
	const { phase, godMode, regen, dispatch } = editor;
	const editable = isEditablePhase(phase);
	return (
		<ExplorerLayout
			header={{
				title: copy.scheduleEditor.title,
				context: editable ? <Legend /> : undefined,
				actions:
					editable && godMode ? (
						<SaveButton {...actionProps(props, editor)} />
					) : undefined,
			}}
			filters={
				editable && godMode ? (
					<FilterBar>
						<ScheduleActions {...actionProps(props, editor)} />
					</FilterBar>
				) : undefined
			}
		>
			{editable ? (
				<>
					<SchedulePanel props={props} editor={editor} />
					<StatisticsPanel props={props} editor={editor} />
					<RegenerateScheduleModal
						show={regen.showModal}
						onCancel={() => regen.setShowModal(false)}
						onRegenerated={(schedule) => {
							regen.setRegenerated(true);
							dispatch({ type: "resetSchedule", schedule, dirty: true });
							regen.setShowModal(false);
						}}
					/>
				</>
			) : (
				<Panel>
					<EmptyState>{copy.scheduleEditor.regularSeasonOnly}</EmptyState>
				</Panel>
			)}
		</ExplorerLayout>
	);
};

export default ScheduleEditor;
