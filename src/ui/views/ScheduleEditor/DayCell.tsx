import { Cluster, Menu, type MenuItem } from "@fne/ui";
import type { Dispatch } from "react";
import { TIME_BETWEEN_GAMES } from "../../../common/constants.ts";
import { copy, fill } from "../../copy.ts";
import type { ScheduleAction } from "./types.ts";

type DayCellProps = {
	day: number;
	godMode: boolean;
	maxDayAlreadyPlayed: number;
	dispatch: Dispatch<ScheduleAction>;
};

const dayItems = ({
	day,
	maxDayAlreadyPlayed,
	dispatch,
}: Omit<DayCellProps, "godMode">): MenuItem[] => {
	const unit = TIME_BETWEEN_GAMES;
	const items: (MenuItem & { show: boolean })[] = [
		{
			id: "delete",
			show: day > maxDayAlreadyPlayed,
			label: fill(copy.scheduleEditor.deleteDay, { unit, day }),
			icon: "trash",
			danger: true,
			onSelect: () => dispatch({ type: "deleteDay", day }),
		},
		{
			id: "above",
			show: day > maxDayAlreadyPlayed,
			label: fill(copy.scheduleEditor.addAbove, { unit }),
			icon: "plus",
			onSelect: () => dispatch({ type: "addDay", day }),
		},
		{
			id: "below",
			show: day + 1 > maxDayAlreadyPlayed,
			label: fill(copy.scheduleEditor.addBelow, { unit }),
			icon: "plus",
			onSelect: () => dispatch({ type: "addDay", day: day + 1 }),
		},
	];
	return items.filter((item) => item.show);
};

export const DayCell = (props: DayCellProps) => {
	const items = dayItems(props);
	if (!props.godMode || items.length === 0) {
		return props.day;
	}
	return (
		<Cluster>
			{props.day}
			<Menu
				label={fill(copy.scheduleEditor.dayActions, { day: props.day })}
				items={items}
			/>
		</Cluster>
	);
};
