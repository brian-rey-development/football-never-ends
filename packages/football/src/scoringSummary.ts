import type {
	PlayByPlayEventOutput,
	PlayByPlayEventScore,
	PlayByPlayEvent,
} from "./playByPlay.ts";

const isScoringSummaryEvent = (event: PlayByPlayEvent<PlayByPlayEventOutput>) =>
	("safety" in event && event.safety) ||
	("td" in event && event.td) ||
	event.type === "extraPoint" ||
	event.type === "twoPointConversionFailed" ||
	// Include missed FGs
	event.type === "fieldGoal" ||
	event.type === "shootoutShot";

export const formatScoringSummaryEvent = (
	event: PlayByPlayEvent<PlayByPlayEventOutput>,
	period: number,
): PlayByPlayEventScore | undefined => {
	if (!isScoringSummaryEvent(event)) {
		return undefined;
	}
	return { ...event, quarter: period } as PlayByPlayEventScore;
};
