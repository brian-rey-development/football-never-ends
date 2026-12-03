import type { PlayerWithoutKey } from "../../../common/types/player.ts";

type Row = PlayerWithoutKey["ratings"][number];

const collegeRowAt = (p: PlayerWithoutKey): Row | undefined =>
	p.ratings.findLast((row) => row.season <= p.draft.year);

// The ratings a player had at his draft. A generated prospect has a single row until he is drafted, which is why the pro code read the first one. A player from college has a row for each college season, and the first is his freshman year.
export const ratingsAtDraft = (p: PlayerWithoutKey): Row =>
	(p.collegeCareer ? collegeRowAt(p) : undefined) ?? p.ratings[0]!;
