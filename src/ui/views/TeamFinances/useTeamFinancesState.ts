import { useState } from "react";
import { useLocal } from "../../util/local.ts";

export type Tab = "salaries" | "budget" | "history";

// The budget tab only exists when the league lets owners set budgets, so a stored budget tab falls back to salaries when it goes away
export const useTeamFinancesState = () => {
	const { budget } = useLocal(["budget"]);
	const [tab, setTab] = useState<Tab>("salaries");
	const shown: Tab = !budget && tab === "budget" ? "salaries" : tab;
	return { shown, setTab, budget };
};
