import { PHASE } from "../../../common/constants.ts";
import type { PlayerOutcome } from "../../../common/tradeSummaryTypes.ts";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { teamUrl } from "../../util/links.ts";

const MOVE_LABEL = {
	freeAgent: copy.tradeSummary.outcome.freeAgent,
	godMode: copy.tradeSummary.outcome.godMode,
	sisyphus: copy.tradeSummary.outcome.sisyphus,
} as const;

type Move = Extract<
	NonNullable<PlayerOutcome>,
	{ type: keyof typeof MOVE_LABEL }
>;
type Trade = Extract<NonNullable<PlayerOutcome>, { type: "trade" }>;

const destination = (outcome: { abbrev: string; season: number }) =>
	fill(copy.tradeSummary.outcome.destination, {
		abbrev: outcome.abbrev,
		season: outcome.season,
	});

const MovedTo = ({ outcome }: { outcome: Move }) => {
	const season =
		outcome.phase > PHASE.PLAYOFFS ? outcome.season + 1 : outcome.season;
	return (
		<div>
			{MOVE_LABEL[outcome.type]}{" "}
			<a href={teamUrl("roster", outcome.tid, season)}>
				{destination(outcome)}
			</a>
		</div>
	);
};

const TradedTo = ({ outcome }: { outcome: Trade }) => {
	const label = destination(outcome);
	return (
		<div>
			{copy.tradeSummary.outcome.tradedTo}{" "}
			{outcome.eid === undefined ? (
				label
			) : (
				<a href={helpers.leagueUrl(["trade_summary", outcome.eid])}>{label}</a>
			)}
		</div>
	);
};

export const Outcome = ({ outcome }: { outcome: PlayerOutcome }) => {
	switch (outcome?.type) {
		case "freeAgent":
		case "godMode":
		case "sisyphus":
			return <MovedTo outcome={outcome} />;
		case "retired":
			return (
				<div>
					{fill(copy.tradeSummary.outcome.retired, { season: outcome.season })}
				</div>
			);
		case "trade":
			return <TradedTo outcome={outcome} />;
		case "tradeBeforeDraft":
			return copy.tradeSummary.outcome.tradeBeforeDraft;
		default:
			return null;
	}
};
