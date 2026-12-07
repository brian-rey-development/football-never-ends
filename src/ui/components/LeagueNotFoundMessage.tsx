import { ButtonLink, Split } from "@fne/ui";
import { GAME_NAME } from "../../common/constants.ts";
import { copy, fill } from "../copy.ts";
import { richInline } from "../util/richText.tsx";

const T = copy.leagueNotFound;
const PRO = "NFL";
const CHROME_BUG_URL =
	"https://bugs.chromium.org/p/chromium/issues/detail?id=340821";

export const LeagueNotFoundMessage = () => {
	const values = { gameName: GAME_NAME, pro: PRO };

	return (
		<>
			<h2>{T.title}</h2>
			<div className="app-not-found-actions">
				<h3>{fill(T.playNow, values)}</h3>
				<ButtonLink variant="primary" href="/new_league">
					{T.createNew}
				</ButtonLink>
				<ButtonLink variant="primary" href="/">
					{T.loadExisting}
				</ButtonLink>
			</div>
			<Split>
				<div>
					<h3>{fill(T.newTo, values)}</h3>
					<p>{fill(T.intro, values)}</p>
					<Split>
						<div>
							<h3>{T.strategyTitle}</h3>
							<p>{T.strategyIntro}</p>
							<ol>
								{T.strategyQuestions.map((question) => (
									<li key={question}>{question}</li>
								))}
							</ol>
							<p>{T.strategyOutro}</p>
						</div>
						<div>
							<h3>{T.qualityTitle}</h3>
							<p>{fill(T.qualityFree, values)}</p>
							<p>{T.qualityNoSpam}</p>
							<p>{T.qualityGoal}</p>
						</div>
					</Split>
				</div>
				<div>
					<h3>{T.expectingTitle}</h3>
					<p>{richInline(T.storage, values)}</p>
					<p>
						{richInline(T.deleted, {
							...values,
							link: <a href={CHROME_BUG_URL}>{fill(T.deletedLink, values)}</a>,
						})}
					</p>
					<p>{T.backup}</p>
				</div>
			</Split>
		</>
	);
};
