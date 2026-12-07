import { PHASE } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { RouteTabs } from "../../components/RouteTabs.tsx";
import { useLocal } from "../../util/local.ts";

export type DraftPage =
	| "draft"
	| "draft_scouting"
	| "draft_board"
	| "draft_picks"
	| "draft_lottery"
	| "draft_history";

const useItems = () => {
	const { phase } = useLocal(["phase"]);
	return [
		...(phase === PHASE.DRAFT
			? [{ id: "draft" as const, label: copy.draft.tabs.live }]
			: []),
		{ id: "draft_scouting" as const, label: copy.terms.prospects.label },
		{ id: "draft_board" as const, label: copy.draft.tabs.board },
		{ id: "draft_picks" as const, label: copy.draft.tabs.picks },
		{ id: "draft_lottery" as const, label: copy.draft.tabs.order },
		{ id: "draft_history" as const, label: copy.draft.tabs.history },
	];
};

// The draft room has one row of tabs, so the board, the prospects and the picks are one click apart and no page adds a second level
export const DraftTabs = ({ value }: { value: DraftPage }) => (
	<RouteTabs
		label={copy.draft.tabs.label}
		items={useItems()}
		value={value}
		route={(page) => [page]}
	/>
);
