import type { WorkerApi } from "@fne/contract";

export type InputAward = Awaited<
	ReturnType<WorkerApi["awardSettings"]["getAwardCandidates"]>
>["awardCandidates"][number][number];

export const getAwardKey = (
	award: Pick<InputAward, "group" | "numTeams" | "shortName" | "rank">,
) =>
	JSON.stringify([
		award.shortName,
		award.group,
		award.numTeams ? award.rank : undefined,
	]);
