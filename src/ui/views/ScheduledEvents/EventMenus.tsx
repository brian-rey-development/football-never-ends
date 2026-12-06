import { Menu, type MenuItem } from "@fne/ui";
import type { ScheduledEvent } from "../../../common/types/gameAttributes.ts";
import { copy } from "../../copy.ts";
import { bulkDelete } from "./actions.ts";
import { formatType } from "./common.tsx";

const EVENT_TYPES = [
	"confsDivs",
	"teamInfo",
	"contraction",
	"expansionDraft",
	"gameAttributes",
	"awards",
	"retirePlayer",
	"unretirePlayer",
] satisfies ScheduledEvent["type"][];

const BULK_TYPES = [
	"all",
	"expansionDraft",
	"contraction",
	"teamInfo",
	"confs",
	"finance",
	"rules",
	"styleOfPlay",
	"awards",
	"retirePlayer",
	"unretirePlayer",
] satisfies (keyof typeof copy.scheduledEvents.bulk)[];

export const AddEventMenu = ({
	disabled,
	onAdd,
}: {
	disabled: boolean;
	onAdd: (type: ScheduledEvent["type"]) => void;
}) => {
	const items: MenuItem[] = EVENT_TYPES.map((type) => ({
		id: type,
		label: formatType(type),
		icon: "plus",
		onSelect: () => onAdd(type),
	}));

	return (
		<Menu
			label={copy.scheduledEvents.addEvent}
			trigger={copy.scheduledEvents.addEvent}
			items={items}
			disabled={disabled}
		/>
	);
};

export const BulkDeleteMenu = () => {
	const items: MenuItem[] = BULK_TYPES.map((type) => ({
		id: type,
		label: copy.scheduledEvents.bulk[type],
		icon: "trash",
		danger: true,
		onSelect: () => {
			void bulkDelete(type);
		},
	}));

	return (
		<Menu
			label={copy.scheduledEvents.bulkDelete}
			trigger={copy.scheduledEvents.bulkDelete}
			items={items}
		/>
	);
};
