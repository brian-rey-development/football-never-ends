import type { UserSlot } from "../../../common/draftBoard.ts";
import {
	EmptyState,
	Panel,
	PickColumn,
	PickStrip,
	TeamMark,
	Text,
	TextLink,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { tierMix } from "./Tier.tsx";

const CAPITAL = copy.draftBoard.capital;

const From = ({ tid }: { tid: number }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[tid];
	return (
		<>
			<TeamMark team={markOfInfo(info)} size="sm" />
			{fill(CAPITAL.from, { team: info?.abbrev ?? "" })}
		</>
	);
};

const Pick = ({ slot, userTid }: { slot: UserSlot; userTid: number }) => (
	<PickColumn
		mix={tierMix(slot.round - 1)}
		round={fill(CAPITAL.round, { round: slot.round })}
		number={fill(CAPITAL.pick, { round: slot.round, pick: slot.pick })}
		status={
			<Text tone="sub">{slot.projected ? CAPITAL.projected : CAPITAL.set}</Text>
		}
		from={
			slot.originalTid === userTid ? undefined : <From tid={slot.originalTid} />
		}
	/>
);

// The picks the whole draft plan is built around, one column per pick in draft order, with the team a traded pick came from
export const Capital = ({
	slots,
	draftYear,
}: {
	slots: UserSlot[];
	draftYear: number;
}) => {
	const { userTid } = useLocal(["userTid"]);
	const projected = slots.some((slot) => slot.projected);
	return (
		<Panel
			title={fill(CAPITAL.title, { season: draftYear })}
			meta={fill(projected ? CAPITAL.projectedCount : CAPITAL.setCount, {
				count: slots.length,
			})}
			actions={
				<TextLink href={helpers.leagueUrl(["draft_picks"])}>
					{CAPITAL.all}
				</TextLink>
			}
		>
			{slots.length === 0 ? (
				<EmptyState>{CAPITAL.none}</EmptyState>
			) : (
				<PickStrip>
					{slots.map((slot) => (
						<Pick
							key={`${slot.round}-${slot.pick}`}
							slot={slot}
							userTid={userTid}
						/>
					))}
				</PickStrip>
			)}
		</Panel>
	);
};
