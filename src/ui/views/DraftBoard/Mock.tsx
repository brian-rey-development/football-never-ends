import type { MockSlot, MockView } from "../../../common/draftBoard.ts";
import { PlayerCell, TeamCell } from "../../components/Cells.tsx";
import {
	Button,
	CheckboxGroup,
	Table,
	EmptyState,
	Stack,
	Tag,
	WorkspacePane,
	usePages,
	useViewState,
	type Column,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { mockColumns } from "./columns.tsx";

const MOCK = copy.draftBoard.mock;
const ONLY_MINE = "mine";
const FIRST_ROUND = 1;

const BoardCell = ({ slot }: { slot: MockSlot }) => (
	<>
		{slot.boardRank}
		{slot.fromBoard ? <Tag>{MOCK.fromBoard}</Tag> : null}
		{slot.alsoThere.length > 0 ? (
			<Text tone="sub">
				{MOCK.alsoThere} {slot.alsoThere.map((p) => p.name).join(", ")}
			</Text>
		) : null}
	</>
);

const prospectColumns: Column<MockSlot>[] = mockColumns.map(
	({ key, label, tip, align, cell }) => ({
		key,
		label,
		tip,
		align,
		cell: (slot: MockSlot) => cell(slot.prospect),
	}),
);

const columns: Column<MockSlot>[] = [
	{
		key: "pick",
		...copy.terms.pick,
		align: "left",
		cell: (slot) => slot.pick,
	},
	{
		key: "team",
		...copy.terms.team,
		align: "left",
		cell: (slot) => <TeamCell tid={slot.tid} name="abbrev" route={null} />,
	},
	{
		key: "player",
		...copy.terms.player,
		align: "left",
		cell: ({ prospect }) => (
			<PlayerCell
				pid={prospect.pid}
				name={prospect.name}
				sub={[prospect.pos]}
			/>
		),
	},
	...prospectColumns,
	{
		key: "board",
		...copy.draftBoard.columns.yourBoard,
		align: "left",
		cell: (slot) => <BoardCell slot={slot} />,
	},
];

const Notices = ({ mock }: { mock: MockView }) => (
	<Stack gap="xs">
		{mock.stale ? (
			<Text tone="sub" as="p">
				{MOCK.stale}
			</Text>
		) : null}
		{mock.projectedOrder ? (
			<Text tone="sub" as="p">
				{MOCK.projectedOrder}
			</Text>
		) : null}
	</Stack>
);

// A page holds one round, the way a draft is read
const picksPerRound = (mock: MockView) =>
	Math.max(1, mock.slots.filter((slot) => slot.round === FIRST_ROUND).length);

const useSlots = (mock: MockView | undefined, onlyMine: boolean) => {
	const all = mock?.slots ?? [];
	const slots = onlyMine ? all.filter((slot) => slot.mine) : all;
	const perPage = mock ? picksPerRound(mock) : 1;
	return usePages(slots, perPage, String(onlyMine), "mock");
};

const SlotTable = ({ shown }: { shown: MockSlot[] }) => (
	<Table
		columns={columns}
		rows={shown}
		rowKey={(slot) => `${slot.round}-${slot.pick}`}
		isSubject={(slot) => slot.mine}
		groupOf={(slot) => ({
			key: String(slot.round),
			label: fill(copy.draftBoard.picks.round, { round: slot.round }),
		})}
		empty={MOCK.emptyMine}
	/>
);

const Actions = ({
	mock,
	draftYear,
	onlyMine,
	setOnlyMine,
}: {
	mock: MockView | undefined;
	draftYear: number;
	onlyMine: boolean;
	setOnlyMine: (value: boolean) => void;
}) => {
	const { busy, run } = useAction();
	return (
		<>
			{mock ? (
				<CheckboxGroup
					label={MOCK.onlyMineLabel}
					options={[{ id: ONLY_MINE, label: MOCK.onlyMine }]}
					value={onlyMine ? [ONLY_MINE] : []}
					onChange={(value) => setOnlyMine(value.includes(ONLY_MINE))}
				/>
			) : null}
			<Button
				variant="primary"
				busy={busy}
				onClick={() =>
					void run(() => toWorker("main", "runMockDraft", draftYear))
				}
			>
				{mock ? MOCK.runAgain : MOCK.run}
			</Button>
			{mock ? (
				<Button
					busy={busy}
					onClick={() =>
						void run(() => toWorker("main", "clearMockDraft", draftYear))
					}
				>
					{MOCK.clear}
				</Button>
			) : null}
		</>
	);
};

// Every pick of the coming draft played out in order, taking the user's board for the user's own picks. It takes the wide pane while it is open, with the board beside it to compare
export const MockPane = ({
	mock,
	draftYear,
}: {
	mock: MockView | undefined;
	draftYear: number;
}) => {
	const [onlyMine, setOnlyMine] = useViewState("mock:mine", false);
	const { shown, pager } = useSlots(mock, onlyMine);
	return (
		<WorkspacePane
			title={MOCK.title}
			actions={
				<Actions
					mock={mock}
					draftYear={draftYear}
					onlyMine={onlyMine}
					setOnlyMine={setOnlyMine}
				/>
			}
			toolbar={mock ? <Notices mock={mock} /> : undefined}
			footer={pager}
		>
			{mock ? (
				<SlotTable shown={shown} />
			) : (
				<EmptyState>{MOCK.empty}</EmptyState>
			)}
		</WorkspacePane>
	);
};
