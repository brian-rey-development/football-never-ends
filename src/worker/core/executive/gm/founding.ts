import { PHASE } from "../../../../common/constants.ts";
import type {
	GmExecutive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { compareMarks } from "../kernel/tenure.ts";

// The league's first GMs run their teams from the start of the season they arrive in. A save from before GMs existed meets them whenever it is next opened, often after the regular season, and a league can begin with a fantasy draft, and either way their first season would not count as theirs
export const foundingMark = (at: TenureMark): TenureMark => ({
	season: at.season,
	phase: PHASE.PRESEASON,
});

const firstStart = (gm: GmExecutive) => gm.tenures[0]?.start;

const sameMark = (a: TenureMark, b: TenureMark) =>
	a.season === b.season && a.phase === b.phase && a.eventEid === b.eventEid;

const earliest = (marks: TenureMark[]) => marks.toSorted(compareMarks)[0];

// The founding GMs are the ones hired together at the league's earliest mark, so a later hire is never moved back
export const repairFounding = (
	executives: readonly GmExecutive[],
): GmExecutive[] => {
	const gms = executives.filter((gm) => gm.role === "gm" && firstStart(gm));
	const first = earliest(gms.map((gm) => firstStart(gm)!));
	if (!first || sameMark(first, foundingMark(first))) {
		return [];
	}
	const start = foundingMark(first);
	return gms
		.filter((gm) => sameMark(firstStart(gm)!, first))
		.map((gm) => ({
			...gm,
			tenures: gm.tenures.map((tenure, i) =>
				i === 0 ? { ...tenure, start } : tenure,
			),
		}));
};
