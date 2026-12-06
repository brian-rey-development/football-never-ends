import { MatchInfo, MatchTerm } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

export const Term = MatchTerm;

export const Info = ({ tip, label }: { tip: string; label: string }) => (
	<MatchInfo
		tip={tip}
		ariaLabel={fill(copy.liveGame.hint.about, { label: label.toLowerCase() })}
	/>
);
