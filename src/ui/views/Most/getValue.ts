import { getField } from "../../../common/utils.ts";
import type { View } from "@fne/contract";

// The column the key belongs to decides the type of the value at that path, so the caller names it
export const getValue = <Value>(
	obj: object,
	key: View<"most">["extraCols"][number]["key"],
): Value => {
	const path = typeof key === "string" ? [key] : key;
	let value: unknown = obj;
	for (const part of path) {
		value = getField(value as object, part); // Throws if a part of the path is missing, like indexing would
	}
	return value as Value;
};
