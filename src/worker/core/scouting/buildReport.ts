import { getReportPrecision } from "../../../common/scoutingReports.ts";
import type {
	Player,
	ScoutingEstimateSnapshot,
	ScoutingReport,
	ScoutingRequest,
} from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import g from "../../util/g.ts";
import type { RatingsEstimate, ScoutingPlayer } from "@fne/football/scouting";
import { estimateRatings } from "./estimate/liveEstimator.ts";
import { buildReportInput, requireDefined } from "./reportInput.ts";
import { generateReportText } from "./reportText.ts";

type Scoutable = ScoutingPlayer & Pick<Player, "ratings">;

const estimateFor = (p: Scoutable, tid: number, level: number) =>
	estimateRatings(p, last(p.ratings), tid, level, {
		purpose: "display",
		ovrs: false,
	});

const toSnapshot = (
	estimate: ReturnType<typeof estimateFor>,
): ScoutingEstimateSnapshot => ({
	ovr: estimate.ovr,
	ovrRange: requireDefined(estimate.ovrRange, "ovrRange"),
	...(estimate.potVisible
		? {
				pot: estimate.pot,
				potRange: requireDefined(estimate.potRange, "potRange"),
			}
		: {}),
});

const getDelivery = (level: number) => ({
	precision: getReportPrecision(level),
	deliveredSeason: g.get("season"),
	deliveredPhase: g.get("phase"),
});

// What the team will know once the report has arrived
const withDelivered = (
	p: Player,
	tid: number,
	delivery: ReturnType<typeof getDelivery>,
): Scoutable => ({
	...p,
	scoutingReports: [...(p.scoutingReports ?? []), { tid, ...delivery }],
});

const estimateAround = (
	p: Player,
	req: ScoutingRequest,
	level: number,
	delivery: ReturnType<typeof getDelivery>,
) => ({
	before: estimateFor(p, req.tid, level),
	after: estimateFor(withDelivered(p, req.tid, delivery), req.tid, level),
});

const nextReportInput = (p: Player, after: RatingsEstimate) =>
	buildReportInput(
		p,
		last(p.ratings).pos,
		p.scoutingReports?.length ?? 0,
		after,
	);

// The report is written from what the team will know once it has arrived, and shows the estimate before and after
export const buildReport = async (
	p: Player,
	req: ScoutingRequest,
	level: number,
): Promise<ScoutingReport> => {
	const delivery = getDelivery(level);
	const { before, after } = estimateAround(p, req, level, delivery);
	const input = await nextReportInput(p, after);
	return {
		tid: req.tid,
		season: req.season,
		phase: req.phase,
		...delivery,
		text: generateReportText(input),
		before: toSnapshot(before),
		after: toSnapshot(after),
	};
};
