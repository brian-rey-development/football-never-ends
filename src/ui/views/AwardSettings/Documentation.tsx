import { copy, fill } from "../../copy.ts";
import { richInline, richLink, richText } from "../../util/richText.tsx";
import { useState } from "react";
import { toWorker } from "../../util/toWorker.ts";
import type { WorkerApi } from "@fne/contract";
import { getCol } from "../../util/getCols.ts";

const D = copy.awardSettings.documentation;

const myGetCol = (stat: string) => {
	if (stat === "seasonFraction") {
		return D.stats.seasonFraction;
	}
	if (stat === "teamGp") {
		return D.stats.teamGp;
	}
	if (stat === "winp") {
		return D.stats.winp;
	}
	if (stat === "teamWs") {
		return D.stats.teamWs;
	}
	if (stat === "won") {
		return D.stats.won;
	}
	if (stat === "numWon") {
		return richInline(D.stats.numWon, {
			code: <code className="text-black">numWon.MVP</code>,
		});
	}
	if (stat === "numWonConsecutive") {
		return richInline(D.stats.numWonConsecutive, {
			code: <code className="text-black">numWonConsecutive.MVP</code>,
		});
	}

	try {
		if (stat.endsWith("Max")) {
			return fill(D.stats.gameHigh, {
				stat: getCol(`stat:${stat.replace("Max", "")}`)?.title ?? "???",
			});
		}

		const col = getCol(`stat:${stat}`);
		return col.desc !== undefined
			? fill(D.stats.titleAndDesc, { title: col.title, desc: col.desc })
			: col.title;
	} catch {
		return "???";
	}
};

export const FunctionDocs = () => richText(D.functionDocs);

const TEXT_MAX_WIDTH = { maxWidth: 648 };

export const Documentation = () => {
	const [state, setState] = useState<
		| {
				show: false;
				variables?: ReturnType<WorkerApi["awardSettings"]["getVariables"]>;
		  }
		| {
				show: true;
				variables: ReturnType<WorkerApi["awardSettings"]["getVariables"]>;
		  }
	>({
		show: false,
	});

	const ulStyle = {
		columnWidth: 350,
	};

	return (
		<>
			<button
				className="btn btn-secondary mb-3"
				onClick={async () => {
					if (state.show) {
						setState({
							show: false,
							variables: state.variables,
						});
					} else if (state.variables) {
						setState({
							show: true,
							variables: state.variables,
						});
					} else {
						const variables = await toWorker(
							"awardSettings",
							"getVariables",
							undefined,
						);
						setState({
							show: true,
							variables,
						});
					}
				}}
			>
				{state.show ? D.hide : D.show}
			</button>
			{state.show ? (
				<>
					<div style={TEXT_MAX_WIDTH}>
						{richText(D.intro)}
						<h2>{D.formulasTitle}</h2>
						{richText(D.formulas)}
						<FunctionDocs />
						{richText(D.statsIntro)}
					</div>
					<h2>{D.availableTitle}</h2>
					<h3>{D.allAwards}</h3>
					<ul className="list-unstyled" style={ulStyle}>
						{state.variables.common.map((stat) => (
							<li key={stat}>
								<code>{stat}</code>: {myGetCol(stat)}
							</li>
						))}
					</ul>
					<h3>{D.normalOnly}</h3>
					<ul className="list-unstyled" style={ulStyle}>
						{state.variables.normalOnly.map((stat) => (
							<li key={stat}>
								<code>{stat}</code>: {myGetCol(stat)}
							</li>
						))}
					</ul>
					<div style={TEXT_MAX_WIDTH}>
						{richText(D.variableNotes, {
							wolfram: richLink(
								D.wolframLink,
								"https://www.wolframalpha.com/input?i=%281%2F%281%2Bx%29%29%5E%281%2F4%29+from+0+to+10",
							),
						})}
					</div>
					<div style={TEXT_MAX_WIDTH}>
						<h3>{D.playoffSeriesOnly}</h3>
						<ul className="list-unstyled" style={ulStyle}>
							{state.variables.playoffSeriesOnly.map((stat) => (
								<li key={stat}>
									<code>{stat}</code>: {myGetCol(stat)}
								</li>
							))}
						</ul>
						<h2>{D.achievementsTitle}</h2>
						{richText(D.achievements, {
							achievements: richLink(D.achievementsLink, "/achievements"),
						})}
						<h2>{D.elseTitle}</h2>
						{richText(D.elseText)}
					</div>
				</>
			) : null}
		</>
	);
};
