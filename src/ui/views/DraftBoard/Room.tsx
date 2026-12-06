import {
	DndContext,
	DragOverlay,
	KeyboardSensor,
	MouseSensor,
	TouchSensor,
	closestCenter,
	pointerWithin,
	useSensor,
	useSensors,
	type CollisionDetection,
	type DragEndEvent,
	type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useState } from "react";
import type { View } from "@fne/contract";
import { DragGhost, Workspace } from "@fne/ui";
import { Board } from "./Board.tsx";
import { InspectContext } from "./columns.tsx";
import { Composition } from "./Composition.tsx";
import { Inspect } from "./Inspect.tsx";
import {
	addEntries,
	dropFromPool,
	dropOf,
	moveEntry,
	poolPidOf,
	prospectsOf,
} from "./model.ts";
import { Pool } from "./Pool.tsx";
import { useBoard } from "./useBoard.ts";

const MOUSE_DISTANCE = 4;
const TOUCH_DELAY = 180;
const TOUCH_TOLERANCE = 6;

// A pointer has to travel a little before a drag starts, and a finger has to rest, so a click or a scroll is never read as a drag
const useRoomSensors = () =>
	useSensors(
		useSensor(MouseSensor, {
			activationConstraint: { distance: MOUSE_DISTANCE },
		}),
		useSensor(TouchSensor, {
			activationConstraint: { delay: TOUCH_DELAY, tolerance: TOUCH_TOLERANCE },
		}),
		useSensor(KeyboardSensor, {
			coordinateGetter: sortableKeyboardCoordinates,
		}),
	);

// A board row lands on the nearest row, but a prospect from the pool only lands where the pointer is over the board, so letting go over the pool adds nobody
const collision: CollisionDetection = (args) =>
	poolPidOf(String(args.active.id)) === undefined
		? closestCenter(args)
		: pointerWithin(args);

const useInspect = () => {
	const [pid, setPid] = useState<number>();
	return { pid, open: setPid, close: () => setPid(undefined) };
};

// The board and the pool side by side, both scrolling on their own, so ranking a player never means scrolling away from the class
export const Room = ({ props }: { props: View<"draftBoard"> }) => {
	const { state, edit } = useBoard(props);
	const prospects = prospectsOf(props);
	const sensors = useRoomSensors();
	const inspect = useInspect();
	const [dragged, setDragged] = useState<number>();
	const onDragStart = ({ active }: DragStartEvent) =>
		setDragged(poolPidOf(String(active.id)));
	const onDragEnd = ({ active, over }: DragEndEvent) => {
		setDragged(undefined);
		if (!over) {
			return;
		}
		const drop = dropOf(String(over.id));
		const fromPool = poolPidOf(String(active.id));
		if (fromPool !== undefined) {
			void edit((current) => dropFromPool(current, fromPool, drop));
		} else if (active.id !== over.id) {
			void edit((current) => moveEntry(current, Number(active.id), drop));
		}
	};
	const onBoard = new Set(state.entries.map((e) => e.pid));
	const index = state.entries.findIndex((e) => e.pid === inspect.pid);
	const shown =
		inspect.pid === undefined ? undefined : prospects.get(inspect.pid);
	return (
		<InspectContext value={inspect.open}>
			<DndContext
				sensors={sensors}
				collisionDetection={collision}
				onDragStart={onDragStart}
				onDragEnd={onDragEnd}
				onDragCancel={() => setDragged(undefined)}
			>
				<Workspace wide={props.stage === "preDraft"}>
					<Board state={state} edit={edit} prospects={prospects} />
					<Pool
						prospects={[...prospects.values()]
							.filter((p) => p.drafted === undefined)
							.toSorted((a, b) => a.publicRank - b.publicRank)}
						onBoard={onBoard}
						positions={props.positions}
						building={props.building}
						onAdd={(pids) => void edit((current) => addEntries(current, pids))}
					/>
				</Workspace>
				<DragOverlay dropAnimation={null}>
					{dragged === undefined ? null : (
						<DragGhost>{prospects.get(dragged)?.name}</DragGhost>
					)}
				</DragOverlay>
			</DndContext>
			<Composition state={state} prospects={prospects} />
			<Inspect
				p={shown}
				placed={
					index < 0
						? undefined
						: { entry: state.entries[index]!, rank: index + 1 }
				}
				tiers={state.tiers}
				edit={edit}
				draftYear={props.draftYear}
				starterOvr={shown ? props.references[shown.pos] : undefined}
				onClose={inspect.close}
			/>
		</InspectContext>
	);
};
