import { useState } from "react";
import type { SortDir } from "@fne/ui";

export const useSort = (initial: string) => {
	const [sort, setSort] = useState<{ key: string; dir: SortDir }>({
		key: initial,
		dir: "desc",
	});
	const onSort = (key: string) =>
		setSort((prev) => ({
			key,
			dir: prev.key === key && prev.dir === "desc" ? "asc" : "desc",
		}));
	return { ...sort, onSort };
};
