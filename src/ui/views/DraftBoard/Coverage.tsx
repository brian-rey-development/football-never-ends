import { POSITIONS } from "@fne/football";
import { CountBars, Stack, Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { formatList } from "../../../common/formatList.ts";
import { coverageOf } from "./model.ts";
import type { Room } from "./useRoom.ts";

const COVERAGE = copy.draftBoard.coverage;

// The positions of the class and every roster need, in the usual position order
const positionsOf = (room: Room) =>
	POSITIONS.filter(
		(pos) => room.view.positions.includes(pos) || room.view.needs.includes(pos),
	);

// How many prospects the board holds at each position, the uncovered ones at 0, crossed with the roster's needs so a need with nobody on the board stands out before the pick is on the clock
export const Coverage = ({ room }: { room: Room }) => {
	const rows = coverageOf(
		room.state,
		room.prospects,
		positionsOf(room),
		room.view.needs,
	);
	const open = rows.filter((row) => row.need && row.count === 0);
	return (
		<Stack gap="xs">
			<Text tone="sub">
				<strong>{COVERAGE.title}</strong>{" "}
				{open.length > 0
					? fill(COVERAGE.openNeeds, {
							positions: formatList(open.map((row) => row.pos)) ?? "",
						})
					: null}
			</Text>
			<CountBars
				label={COVERAGE.label}
				rows={rows.map(({ pos, count, need }) => ({
					key: pos,
					label: pos,
					count,
					flag: need ? COVERAGE.need : undefined,
					tone: need && count === 0 ? "worse" : "accent",
				}))}
			/>
		</Stack>
	);
};
