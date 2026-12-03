import type { Col } from "../types/table.ts";

// A column without its tooltip, which is screen copy and lives in src/ui/copy.json under columns
export type ColDef = Omit<Col, "title" | "desc"> & { title?: string };

export type ColTable = Readonly<Record<string, ColDef>>;

export const HIGH_FIRST = {
	sortSequence: ["desc", "asc"],
	sortType: "number",
} as const satisfies ColDef;

export const LOW_FIRST = {
	sortSequence: ["asc", "desc"],
	sortType: "number",
} as const satisfies ColDef;
