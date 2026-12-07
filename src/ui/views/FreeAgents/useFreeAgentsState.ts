import { useViewState } from "@fne/ui";
import { canSignFreeAgentsInPhase } from "../../../common/transactionPhases.ts";
import { THOUSANDS_PER_MILLION } from "../../components/domain/money.ts";
import { useLocal } from "../../util/local.ts";
import { INITIAL_FILTERS, type CapRules } from "./model.ts";

type CapView = { capSpace: number; challengeNoFreeAgents: boolean };

export const useCapRules = (view: CapView): CapRules => {
	const { minContract, salaryCapType } = useLocal([
		"minContract",
		"salaryCapType",
	]);
	return {
		space: view.capSpace * THOUSANDS_PER_MILLION,
		minContract,
		noCap: salaryCapType === "none",
		minimumOnly: view.challengeNoFreeAgents,
	};
};

// The filters of the screen's list, and whether free agency is open for signing in this phase
export const useFreeAgentsState = () => {
	const { phase } = useLocal(["phase"]);
	const [filters, setFilters] = useViewState("filters", INITIAL_FILTERS);
	return {
		filters,
		setFilters,
		resetKey: JSON.stringify(filters),
		open: canSignFreeAgentsInPhase(phase),
	};
};

export type FreeAgentsState = ReturnType<typeof useFreeAgentsState>;
