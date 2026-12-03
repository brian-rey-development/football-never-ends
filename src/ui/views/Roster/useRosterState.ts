import { useState } from "react";
import { useSort } from "@fne/ui";
import { safeLocalStorage } from "../../util/safeLocalStorage.ts";
import type { Layout, WorkspaceState } from "./Workspace.tsx";
import { ALL_POSITIONS, type Filters, type SortState } from "./model.ts";

const COLUMNS_KEY = "fneRosterColumns";
const DEFAULT_SORT: SortState = { key: "ovr", dir: "desc" };
const ASCENDING_FIRST = new Set(["player", "age", "exp", "draft"]);

const readColumns = (fallback: string[]) => {
	try {
		const parsed: unknown = JSON.parse(
			safeLocalStorage.getItem(COLUMNS_KEY) ?? "null",
		);
		return Array.isArray(parsed) && parsed.every((id) => typeof id === "string")
			? parsed
			: fallback;
	} catch {
		return fallback;
	}
};

// The custom table is the one view a GM shapes, so its columns survive reloads
export const useCustomColumns = (fallback: string[]) => {
	const [columns, setColumns] = useState(() => readColumns(fallback));
	const update = (next: string[]) => {
		setColumns(next);
		safeLocalStorage.setItem(COLUMNS_KEY, JSON.stringify(next));
	};
	return [columns, update] as const;
};

export const useWorkspaceState = (): WorkspaceState => {
	const [filters, setFilters] = useState<Filters>({
		pos: ALL_POSITIONS,
		query: "",
	});
	const [layout, setLayout] = useState<Layout>("grouped");
	const { key, dir, onSort } = useSort(DEFAULT_SORT, ASCENDING_FIRST);
	const [selected, setSelected] = useState<number | undefined>(undefined);
	return {
		filters,
		setFilters,
		layout,
		setLayout,
		sort: { key, dir },
		onSort,
		selected,
		onSelect: setSelected,
		clearSelection: () => setSelected(undefined),
	};
};
