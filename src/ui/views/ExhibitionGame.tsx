import { copy, fill } from "../copy.ts";
import type { View } from "@fne/contract";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { LiveGame } from "./LiveGame/index.tsx";
import { teamsInDisplayOrder } from "../util/boxScoreDisplayOrder.ts";

const ExhibitionGame = ({ liveSim }: View<"exhibitionGame">) => {
	const teamName = (t: (typeof liveSim)["initialBoxScore"]["teams"][number]) =>
		`${t.season} ${t.region} ${t.name}`;
	const [awayTeam, homeTeam] = teamsInDisplayOrder(
		liveSim.initialBoxScore.teams,
	);
	useTitleBar({
		title: copy.exhibition.pageTitle,
		titleLong: fill(copy.exhibition.gameTitleLong, {
			away: teamName(awayTeam),
			home: teamName(homeTeam),
		}),
		hideNewWindow: true,
		hideBar: true,
	});

	return (
		<>
			<header className="exh-head">
				<div>
					<h1>{copy.exhibition.pageTitle}</h1>
					<p>
						{fill(copy.exhibition.matchup, {
							away: teamName(awayTeam),
							home: teamName(homeTeam),
						})}
					</p>
				</div>
				<a className="btn btn-light-bordered" href="/exhibition">
					{copy.exhibition.newGame}
				</a>
			</header>
			<LiveGame {...liveSim} />
		</>
	);
};

export default ExhibitionGame;
