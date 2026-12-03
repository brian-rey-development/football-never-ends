import { useState } from "react";
import { seasonPhaseFacts } from "../../util/seasonPhaseFacts.ts";
import type { View } from "@fne/contract";
import { EntityHeader, Page, Tabs, type Option } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { copy } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { useLocal } from "../../util/local.ts";
import { AvailableTab } from "./AvailableTab.tsx";
import { HeadsTab } from "./HeadsTab.tsx";

type Tab = "heads" | "available";

const TABS: Option<Tab>[] = [
	{ id: "heads", label: copy.coaches.tabs.heads },
	{ id: "available", label: copy.coaches.tabs.available },
];

const Coaches = (props: View<"coaches">) => {
	const [tab, setTab] = useState<Tab>("heads");
	const local = useLocal(["phase", "season", "teamInfoCache", "userTid"]);
	useTitleBar({ title: copy.coaches.title, hideBar: true });
	const colors = local.teamInfoCache[local.userTid]?.colors ?? [];
	return (
		<Page accent={teamAccentVars(colors)}>
			<EntityHeader
				title={copy.coaches.title}
				facts={seasonPhaseFacts(local.season, local.phase)}
				tabs={
					<Tabs
						label={copy.coaches.tabs.label}
						items={TABS}
						value={tab}
						onChange={setTab}
					/>
				}
			/>
			{tab === "heads" ? <HeadsTab {...props} /> : <AvailableTab {...props} />}
		</Page>
	);
};

export default Coaches;
