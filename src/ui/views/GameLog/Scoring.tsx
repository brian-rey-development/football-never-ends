import { processEvents } from "../../util/scoringSummary.tsx";
import { quarterText, type SavedGame } from "./model.ts";
import { Text } from "@fne/ui";
import { copy } from "../../copy.ts";

// Same list as the live Match Center, built from the summary a saved game keeps instead of its plays
export const SavedScoring = ({
	game,
	heading = true,
}: {
	game: SavedGame;
	heading?: boolean;
}) => {
	const entries = processEvents(game.scoringSummary, game.numPeriods);
	return (
		<section className="mc-scoring">
			{heading ? (
				<h3 className="mc-h3">{copy.liveGame.scoring.title}</h3>
			) : null}
			{entries.length === 0 ? (
				<Text tone="muted" as="p" className="mc-none">
					{copy.gameLog.noPoints}
				</Text>
			) : (
				<ol>
					{entries.map((entry, i) => {
						const team = game.teams[entry.t];
						return (
							<li key={i} className={`t${entry.t}`}>
								<span className="q">{quarterText(entry.quarter)}</span>
								{team.imgURL ? (
									<img src={team.imgURLSmall ?? team.imgURL} alt="" />
								) : (
									<span />
								)}
								<Text
									tone={entry.noPoints ? "muted" : undefined}
									className="what"
								>
									<b>{entry.text}</b>
								</Text>
								<span className="score">
									<b className={entry.t === 1 ? "mc-team-ink" : undefined}>
										{entry.score[1]}
									</b>
									{"–"}
									<b className={entry.t === 0 ? "mc-team-ink" : undefined}>
										{entry.score[0]}
									</b>
								</span>
							</li>
						);
					})}
				</ol>
			)}
		</section>
	);
};
