import { type ColTable, HIGH_FIRST } from "../types.ts";

export const passingStatCols = {
	"stat:pssCmp": { ...HIGH_FIRST, title: "Cmp" },
	"stat:pss": { ...HIGH_FIRST, title: "Att" },
	"stat:pssYds": { ...HIGH_FIRST, title: "Yds" },
	"stat:pssTD": { ...HIGH_FIRST, title: "TD" },
	"stat:pssInt": { ...HIGH_FIRST, title: "Int" },
	"stat:pssLng": { ...HIGH_FIRST, title: "Lng" },
	"stat:pssSk": { ...HIGH_FIRST, title: "Sk" },
	"stat:pssSkYds": { ...HIGH_FIRST, title: "Yds" },
	"stat:cmpPct": { ...HIGH_FIRST, title: "Pct" },
	"stat:qbRat": { ...HIGH_FIRST, title: "QBRat" },
	"stat:pssTDPct": { ...HIGH_FIRST, title: "TD%" },
	"stat:pssIntPct": { ...HIGH_FIRST, title: "Int%" },
	"stat:pssYdsPerAtt": { ...HIGH_FIRST, title: "Y/A" },
	"stat:pssAdjYdsPerAtt": { ...HIGH_FIRST, title: "AY/A" },
	"stat:pssYdsPerCmp": { ...HIGH_FIRST, title: "Y/C" },
	"stat:pssYdsPerGame": { ...HIGH_FIRST, title: "Y/G" },
	"stat:pssNetYdsPerAtt": { ...HIGH_FIRST, title: "NY/A" },
	"stat:pssAdjNetYdsPerAtt": { ...HIGH_FIRST, title: "ANY/A" },
	"stat:pssSkPct": { ...HIGH_FIRST, title: "Sk%" },
} as const satisfies ColTable;
