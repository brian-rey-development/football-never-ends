import type { DraftPickSeason } from "../../../common/types/draft.ts";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { teamUrl } from "../../util/links.ts";

type PickAsset = {
	abbrev?: string;
	pick?: number;
	round: number;
	season: DraftPickSeason;
	tid: number;
	type: "realizedPick" | "unrealizedPick";
};

type PickTextProps = { asset: PickAsset; season: number };

const PickSeason = ({ asset, season }: PickTextProps) => {
	if (asset.season === "fantasy" || asset.season === "expansion") {
		const template =
			asset.season === "fantasy"
				? copy.tradeSummary.pick.fantasyDraft
				: copy.tradeSummary.pick.expansionDraft;
		return fill(template, { season });
	}
	const href =
		asset.type === "realizedPick"
			? helpers.leagueUrl(["draft_history", asset.season])
			: helpers.leagueUrl(["draft_scouting"]);
	return <a href={href}>{asset.season}</a>;
};

const pickDetails = ({ asset, season }: PickTextProps) => [
	...(asset.pick !== undefined && asset.pick > 0 ? [`#${asset.pick}`] : []),
	...(asset.abbrev
		? [
				<a
					key="team"
					href={teamUrl(
						"roster",
						asset.tid,
						typeof asset.season === "number" ? asset.season : season,
					)}
				>
					{asset.abbrev}
				</a>,
			]
		: []),
];

const PickText = (props: PickTextProps) => {
	const details = pickDetails(props);
	return (
		<>
			<PickSeason {...props} />{" "}
			{fill(copy.tradeSummary.pick.round, {
				ordinal: helpers.ordinal(props.asset.round),
			})}
			{details.length > 0 ? (
				<>
					{" "}
					({details[0]}
					{details.length > 1 ? <>, {details[1]}</> : null})
				</>
			) : null}
		</>
	);
};

export default PickText;
