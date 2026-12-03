import { copy } from "../copy.ts";
import { toolPage } from "../components/ToolFrame.tsx";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import type { View } from "@fne/contract";

const style = { maxWidth: "18rem" };

const AllStar = ({ allStarType }: View<"allStar">) => {
	useTitleBar({
		hideBar: true,
		title: copy.allStar.title,
	});

	return (
		<div
			className="d-flex flex-wrap"
			style={{
				gap: "1rem",
			}}
		>
			<div className="card" style={style}>
				<div className="card-body">
					<h3 className="card-title">{copy.allStar.teams.title}</h3>
					<p className="card-text">{copy.allStar.teams.text}</p>
					<a
						href={helpers.leagueUrl(["all_star", "teams"])}
						className="btn btn-primary stretched-link"
					>
						{copy.allStar.teams.link}
					</a>
				</div>
			</div>
			<div className="card" style={style}>
				<div className="card-body">
					<h3 className="card-title">{copy.allStar.game.title}</h3>
					<p className="card-text">
						{allStarType === "byConf"
							? copy.allStar.game.textByConf
							: copy.allStar.game.textLeague}
					</p>
					<a
						href={helpers.leagueUrl(["daily_schedule"])}
						className="btn btn-primary stretched-link"
					>
						{copy.allStar.game.link}
					</a>
				</div>
			</div>
			<div className="card" style={style}>
				<div className="card-body">
					<h3 className="card-title">{copy.allStar.history.title}</h3>
					<p className="card-text">{copy.allStar.history.text}</p>
					<a
						href={helpers.leagueUrl(["all_star", "history"])}
						className="btn btn-primary stretched-link"
					>
						{copy.allStar.history.link}
					</a>
				</div>
			</div>
		</div>
	);
};

export default toolPage(AllStar, {
	context: copy.allStar.context,
	title: copy.allStar.title,
});
