import type { View } from "@fne/contract";
import {
	ExplorerLayout,
	FilterBar,
	SearchField,
	Tabs,
	useViewState,
	type Option,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { seasonPhaseFacts } from "../../util/seasonPhaseFacts.ts";
import { AvailableTab } from "./AvailableTab.tsx";
import { HeadsTab } from "./HeadsTab.tsx";

type Tab = "heads" | "available";

const TABS: Option<Tab>[] = [
	{ id: "heads", label: copy.coaches.tabs.heads },
	{ id: "available", label: copy.coaches.tabs.available },
];

const Coaches = (props: View<"coaches">) => {
	const [tab, setTab] = useViewState<Tab>("tab", "heads");
	const [query, setQuery] = useViewState("query", "");
	const { phase, season } = useLocal(["phase", "season"]);
	return (
		<ExplorerLayout
			header={{
				title: copy.coaches.title,
				facts: seasonPhaseFacts(season, phase),
				tabs: (
					<Tabs
						label={copy.coaches.tabs.label}
						items={TABS}
						value={tab}
						onChange={setTab}
					/>
				),
			}}
			filters={
				<FilterBar
					search={
						<SearchField
							value={query}
							onChange={setQuery}
							label={copy.coaches.search.label}
							placeholder={copy.coaches.search.placeholder}
						/>
					}
				/>
			}
		>
			{tab === "heads" ? (
				<HeadsTab {...props} query={query} />
			) : (
				<AvailableTab {...props} query={query} />
			)}
		</ExplorerLayout>
	);
};

export default Coaches;
