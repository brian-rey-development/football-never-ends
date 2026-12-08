import type { FormId } from "../types.ts";

// Running backs then tight ends on the field, which is how FNE names a group
export const FORMS_BY_PERSONNEL: Record<"11" | "21" | "22", FormId[]> = {
	"11": ["single", "gun", "trips", "pistol", "spread", "bunch", "empty"],
	"21": ["iform"],
	"22": ["jumbo"],
};
