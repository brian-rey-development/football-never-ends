import { useState } from "react";
import type { View } from "@fne/contract";
import { ProfileLayout, Tabs, teamAccentVars } from "@fne/ui";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { useIdentity } from "./Header.tsx";
import { overviewOf } from "./Overview.tsx";
import { Relationship } from "./Relationship.tsx";
import { Strategy } from "./Strategy.tsx";
import { Transactions } from "./Transactions.tsx";
import { useGmStrategy, type StrategyState } from "./useGmStrategy.ts";

type TabKey = "overview" | "strategy" | "relationship" | "transactions";

const TABS: { id: TabKey; label: string }[] = [
	{ id: "overview", label: copy.gm.tabs.overview },
	{ id: "strategy", label: copy.gm.tabs.strategy },
	{ id: "relationship", label: copy.gm.tabs.relationship },
	{ id: "transactions", label: copy.terms.transactions.label },
];

// The tabs past the overview are one wide body each, so they fill the width under the identity band
const WideTab = ({
	tab,
	props,
	strategy,
}: {
	tab: TabKey;
	props: View<"gm">;
	strategy: StrategyState;
}) => {
	switch (tab) {
		case "strategy":
			return <Strategy strategy={strategy} />;
		case "relationship":
			return (
				<Relationship
					relationship={props.relationship}
					gm={props.gm}
					meetings={props.meetings}
					team={props.team}
				/>
			);
		case "transactions":
			return <Transactions transactions={props.transactions} />;
		default:
			return null;
	}
};

// A general manager read like a player: identity and record in the band, then how he runs the team tab by tab
const Gm = (props: View<"gm">) => {
	const [tab, setTab] = useState<TabKey>("overview");
	const { season, teamInfoCache } = useLocal(["season", "teamInfoCache"]);
	const strategy = useGmStrategy(props.gm.eid);
	const colors = props.team ? teamInfoCache[props.team.tid]?.colors : undefined;
	const identity = useIdentity({
		...props,
		season,
		strategy,
		tabs: (
			<Tabs
				label={copy.gm.tabs.label}
				items={TABS}
				value={tab}
				onChange={setTab}
			/>
		),
	});
	const columns = tab === "overview" ? overviewOf(props) : {};
	return (
		<ProfileLayout
			identity={identity}
			accent={teamAccentVars(colors ?? [])}
			{...columns}
		>
			<WideTab tab={tab} props={props} strategy={strategy} />
		</ProfileLayout>
	);
};

export default Gm;
