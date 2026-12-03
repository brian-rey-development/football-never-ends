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
			<div className="my-5 text-center">
				<h3>{fill(T.playNow, values)}</h3>
				<a href="/new_league" className="btn btn-success btn-lg m-2">
					{T.createNew}
				</a>
				<span className="d-none d-sm-inline me-5" />
				<a href="/" className="btn btn-primary btn-lg m-2">
					{T.loadExisting}
				</a>
			</div>
			<div className="row">
				<div className="col-md-6">
					<h3>{fill(T.newTo, values)}</h3>
					<p>{fill(T.intro, values)}</p>
					<div className="row">
						<div className="col-sm-6 col-md-12 col-lg-6">
							<h3>{T.strategyTitle}</h3>
							<p>{T.strategyIntro}</p>
							<ol>
								{T.strategyQuestions.map((question) => (
									<li key={question}>{question}</li>
								))}
							</ol>
							<p>{T.strategyOutro}</p>
						</div>
						<div className="col-sm-6 col-md-12 col-lg-6">
							<h3>{T.qualityTitle}</h3>
							<p>{fill(T.qualityFree, values)}</p>
							<p>{T.qualityNoSpam}</p>
							<p>{T.qualityGoal}</p>
						</div>
					</div>
				</div>
				<div className="col-md-6">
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
			</div>
		</>
	);
};
