import { ButtonLink, Page, PageHeader } from "@fne/ui";
import { copy, fill } from "../copy.ts";
import type { View } from "@fne/contract";
import { LiveGame } from "./LiveGame/index.tsx";
import { teamsInDisplayOrder } from "../util/boxScoreDisplayOrder.ts";

type Teams = View<"exhibitionGame">["liveSim"]["initialBoxScore"]["teams"];

const teamName = (t: Teams[number]) => `${t.season} ${t.region} ${t.name}`;

const ExhibitionGame = ({
	liveSim,
	fieldTracks,
	point,
}: View<"exhibitionGame">) => {
	const [awayTeam, homeTeam] = teamsInDisplayOrder(
		liveSim.initialBoxScore.teams,
	);

	return (
		<Page>
			<PageHeader
				title={copy.exhibition.pageTitle}
				meta={fill(copy.exhibition.matchup, {
					away: teamName(awayTeam),
					home: teamName(homeTeam),
				})}
				actions={
					<ButtonLink href="/exhibition">{copy.exhibition.newGame}</ButtonLink>
				}
			/>
			<LiveGame {...liveSim} fieldTracks={fieldTracks} point={point} />
		</Page>
	);
};

export default ExhibitionGame;
