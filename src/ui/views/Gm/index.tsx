import { useState } from "react";
import type { View } from "@fne/contract";
import { Page, Tabs } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { Header } from "./Header.tsx";
import { fullName } from "../../util/links.ts";
import { Overview } from "./Overview.tsx";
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

const TabBody = ({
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
			return <Overview {...props} />;
	}
};

const Gm = (props: View<"gm">) => {
	const [tab, setTab] = useState<TabKey>("overview");
	const { season, teamInfoCache } = useLocal(["season", "teamInfoCache"]);
	const strategy = useGmStrategy(props.gm.eid);
	useTitleBar({ title: fullName(props.gm), hideBar: true });
	const colors = props.team ? teamInfoCache[props.team.tid]?.colors : undefined;
	return (
		<Page accent={teamAccentVars(colors ?? [])}>
			<Header
				{...props}
				season={season}
				strategy={strategy}
				tabs={
					<Tabs
						label={copy.gm.tabs.label}
						items={TABS}
						value={tab}
						onChange={setTab}
					/>
				}
			/>
			<TabBody tab={tab} props={props} strategy={strategy} />
		</Page>
	);
};

export default Gm;
