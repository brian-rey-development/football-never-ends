import type { CSSProperties } from "react";
import type { UserSlot } from "../../../common/draftBoard.ts";
import { EmptyState, Panel, TeamMark, TextLink, Text } from "@fne/ui";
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
		<span className="dr-capital-from">
			<TeamMark team={markOfInfo(info)} size="sm" />
			{fill(CAPITAL.from, { team: info?.abbrev ?? "" })}
		</span>
	);
};

const Pick = ({ slot, userTid }: { slot: UserSlot; userTid: number }) => (
	<li
		className="dr-capital-pick"
		style={{ "--dr-tier-mix": tierMix(slot.round - 1) } as CSSProperties}
	>
		<span className="dr-capital-round">
			{fill(CAPITAL.round, { round: slot.round })}
		</span>
		<span className="dr-capital-number">
			{fill(CAPITAL.pick, { round: slot.round, pick: slot.pick })}
		</span>
		<Text tone="sub">{slot.projected ? CAPITAL.projected : CAPITAL.set}</Text>
		{slot.originalTid === userTid ? null : <From tid={slot.originalTid} />}
	</li>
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
				<ol className="dr-capital">
					{slots.map((slot) => (
						<Pick
							key={`${slot.round}-${slot.pick}`}
							slot={slot}
							userTid={userTid}
						/>
					))}
				</ol>
			)}
		</Panel>
	);
};
