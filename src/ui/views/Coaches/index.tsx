import type { View } from "@fne/contract";
import {
	ExplorerLayout,
	FilterBar,
	SearchField,
	Segmented,
	Tabs,
	useViewState,
	type Option,
} from "@fne/ui";
import type { StaffRole } from "../../../common/staffSkills.ts";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { seasonPhaseFacts } from "../../util/seasonPhaseFacts.ts";
import { AvailableTab } from "./AvailableTab.tsx";
import { EmployedTab } from "./EmployedTab.tsx";

type Tab = "employed" | "available";

const TABS: Option<Tab>[] = [
	{ id: "employed", label: copy.coaches.tabs.employed },
	{ id: "available", label: copy.coaches.tabs.available },
];

const ROLES: Option<StaffRole>[] = [
	{ id: "coach", label: copy.coaches.roles.coach },
	{ id: "oc", label: copy.coaches.roles.oc },
	{ id: "dc", label: copy.coaches.roles.dc },
];

const Coaches = (props: View<"coaches">) => {
	const [tab, setTab] = useViewState<Tab>("tab", "employed");
	const [role, setRole] = useViewState<StaffRole>("role", "coach");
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
				>
					{tab === "employed" ? (
						<Segmented
							label={copy.coaches.roles.label}
							items={ROLES}
							value={role}
							onChange={setRole}
						/>
					) : undefined}
				</FilterBar>
			}
		>
			{tab === "employed" ? (
				<EmployedTab {...props} staffRole={role} query={query} />
			) : (
				<AvailableTab {...props} query={query} />
			)}
		</ExplorerLayout>
	);
};

export default Coaches;
