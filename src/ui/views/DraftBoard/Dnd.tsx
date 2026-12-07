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
import { useState, type ReactNode } from "react";
import { DragGhost } from "@fne/ui";
import { dropFromPool, dropOf, moveEntry, poolPidOf } from "./model.ts";
import type { Room } from "./useRoom.ts";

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

const onDrop = (room: Room, { active, over }: DragEndEvent) => {
	if (!over) {
		return;
	}
	const drop = dropOf(String(over.id));
	const fromPool = poolPidOf(String(active.id));
	if (fromPool !== undefined) {
		void room.edit((current) => dropFromPool(current, fromPool, drop));
	} else if (active.id !== over.id) {
		void room.edit((current) => moveEntry(current, Number(active.id), drop));
	}
};

// Rows move within the board, between its tiers and in from the pool, and the carried prospect's name follows the pointer
export const RoomDnd = ({
	room,
	children,
}: {
	room: Room;
	children: ReactNode;
}) => {
	const sensors = useRoomSensors();
	const [dragged, setDragged] = useState<number>();
	return (
		<DndContext
			sensors={sensors}
			collisionDetection={collision}
			onDragStart={({ active }: DragStartEvent) =>
				setDragged(poolPidOf(String(active.id)))
			}
			onDragEnd={(event) => {
				setDragged(undefined);
				onDrop(room, event);
			}}
			onDragCancel={() => setDragged(undefined)}
		>
			{children}
			<DragOverlay dropAnimation={null}>
				{dragged === undefined ? null : (
					<DragGhost>{room.prospects.get(dragged)?.name}</DragGhost>
				)}
			</DragOverlay>
		</DndContext>
	);
};
