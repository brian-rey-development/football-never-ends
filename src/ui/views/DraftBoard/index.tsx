import type { View } from "@fne/contract";
import { Button, WorkspaceLayout, useViewState } from "@fne/ui";
import { copy } from "../../copy.ts";
import { useRoomHeader } from "../Draft/roomHeader.tsx";
import { BoardPane } from "./Board.tsx";
import { Capital } from "./Capital.tsx";
import { ReferencesContext } from "./columns.tsx";
import { RoomDnd } from "./Dnd.tsx";
import { MockPane } from "./Mock.tsx";
import { PoolPane } from "./Pool.tsx";
import { ProspectSheet } from "./Sheet.tsx";
import { useRoom } from "./useRoom.ts";

type Props = View<"draftBoard">;

const MOCK = copy.draftBoard.mock;

const factsOf = (props: Props) => [
	{
		label: copy.draftBoard.stageLabel,
		value: copy.draftBoard.stage[props.stage],
	},
	...(props.inCollege
		? [{ label: copy.draftBoard.classLabel, value: copy.draftBoard.inCollege }]
		: []),
];

// The draft room's board: the user's own ranking of the coming class in tiers, the wider pane, beside the class in the league's order, each scrolling on its own, with a prospect opened in a sheet that leaves both in sight. The mock draft takes the wide pane when it is open, the board beside it
const DraftBoard = (props: Props) => {
	const room = useRoom(props);
	const [mocking, setMocking] = useViewState("mocking", false);
	const header = useRoomHeader({
		page: "draft_board",
		season: props.draftYear,
		facts: factsOf(props),
		actions: (
			<Button onClick={() => setMocking(!mocking)}>
				{mocking ? MOCK.close : MOCK.open}
			</Button>
		),
	});
	const board = <BoardPane room={room} />;
	return (
		<ReferencesContext value={props.references}>
			<RoomDnd room={room}>
				<WorkspaceLayout
					header={header}
					strip={<Capital slots={props.userSlots} />}
					primary={
						mocking ? (
							<MockPane mock={props.mock} draftYear={props.draftYear} />
						) : (
							board
						)
					}
					secondary={mocking ? board : <PoolPane room={room} />}
				/>
			</RoomDnd>
			<ProspectSheet room={room} />
		</ReferencesContext>
	);
};

export default DraftBoard;
