import type { Dispatch } from "react";
import { Dropdown } from "react-bootstrap";
import { TIME_BETWEEN_GAMES } from "../../../common/constants.ts";
import { copy, fill } from "../../copy.ts";
import { height } from "./FancySelect.tsx";
import type { ScheduleAction } from "./types.ts";

type DayCellProps = {
	day: number;
	godMode: boolean;
	maxDayAlreadyPlayed: number;
	dispatch: Dispatch<ScheduleAction>;
};

const DayMenuItem = ({
	show,
	label,
	onClick,
}: {
	show: boolean;
	label: string;
	onClick: () => void;
}) => (show ? <Dropdown.Item onClick={onClick}>{label}</Dropdown.Item> : null);

const DayMenu = ({
	day,
	maxDayAlreadyPlayed,
	dispatch,
}: Omit<DayCellProps, "godMode">) => (
	// popperConfig renderOnMount is https://github.com/react-bootstrap/react-bootstrap/issues/6750#issuecomment-2609409983
	<Dropdown.Menu popperConfig={{ strategy: "fixed" }} renderOnMount>
		<DayMenuItem
			show={day > maxDayAlreadyPlayed}
			onClick={() => {
				dispatch({ type: "deleteDay", day });
			}}
			label={fill(copy.scheduleEditor.deleteDay, {
				unit: TIME_BETWEEN_GAMES,
				day,
			})}
		/>
		<DayMenuItem
			show={day > maxDayAlreadyPlayed}
			onClick={() => {
				dispatch({ type: "addDay", day });
			}}
			label={fill(copy.scheduleEditor.addAbove, { unit: TIME_BETWEEN_GAMES })}
		/>
		<DayMenuItem
			show={day + 1 > maxDayAlreadyPlayed}
			onClick={() => {
				dispatch({ type: "addDay", day: day + 1 });
			}}
			label={fill(copy.scheduleEditor.addBelow, { unit: TIME_BETWEEN_GAMES })}
		/>
	</Dropdown.Menu>
);

export const DayCell = (props: DayCellProps) => (
	<Dropdown>
		<Dropdown.Toggle
			bsPrefix="no-caret"
			style={{
				height,
			}}
			title={copy.scheduleEditor.actions}
			variant="btn-link border-0 py-0 px-2 w-100 d-flex align-items-center justify-content-end"
		>
			<span>
				{props.day}{" "}
				<span className="glyphicon glyphicon-option-vertical text-body-secondary" />
			</span>
		</Dropdown.Toggle>
		{props.godMode ? <DayMenu {...props} /> : null}
	</Dropdown>
);
