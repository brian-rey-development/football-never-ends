import type { UserSlot } from "../../../common/draftBoard.ts";
import { Cluster, StatGrid, TeamMark, Text, type StatItem } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";

const CAPITAL = copy.draftBoard.capital;

const From = ({ tid }: { tid: number }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[tid];
	return (
		<Cluster gap="xs" nowrap>
			<TeamMark team={markOfInfo(info)} size="sm" />
			{fill(CAPITAL.from, { team: info?.abbrev ?? "" })}
		</Cluster>
	);
};

const itemOf = (slot: UserSlot, userTid: number): StatItem => ({
	label: fill(CAPITAL.round, { round: slot.round }),
	value: fill(CAPITAL.pick, { round: slot.round, pick: slot.pick }),
	note:
		slot.originalTid === userTid ? undefined : <From tid={slot.originalTid} />,
});

// The picks the plan is built around, one figure per pick in draft order on one line, with the team a traded pick came from. It is static during the work, so it stays a strip and leaves the height to the board
export const Capital = ({ slots }: { slots: UserSlot[] }) => {
	const { userTid } = useLocal(["userTid"]);
	const projected = slots.some((slot) => slot.projected);
	return (
		<Cluster gap="lg" nowrap>
			<div>
				<strong>{CAPITAL.title}</strong>
				<Text tone="sub">{projected ? CAPITAL.projected : CAPITAL.set}</Text>
			</div>
			{slots.length === 0 ? (
				<Text tone="muted">{CAPITAL.none}</Text>
			) : (
				<StatGrid
					size="sm"
					columns={slots.length}
					phone="keep"
					items={slots.map((slot) => itemOf(slot, userTid))}
				/>
			)}
		</Cluster>
	);
};
