import { copy, fill } from "../../copy.ts";
import { richInline, richLink, richText } from "../../util/richText.tsx";
import { useState } from "react";
import { toWorker } from "../../util/toWorker.ts";
import type { WorkerApi } from "@fne/contract";
import { getCol } from "../../util/getCols.ts";
import { Button, SectionHeading, Stack } from "@fne/ui";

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
			code: <code>numWon.MVP</code>,
		});
	}
	if (stat === "numWonConsecutive") {
		return richInline(D.stats.numWonConsecutive, {
			code: <code>numWonConsecutive.MVP</code>,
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

const LIST_STYLE = { columnWidth: 350, listStyle: "none", padding: 0 } as const;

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

	return (
		<Stack>
			<Button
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
			</Button>
			{state.show ? (
				<>
					<div style={TEXT_MAX_WIDTH}>
						{richText(D.intro)}
						<SectionHeading>{D.formulasTitle}</SectionHeading>
						{richText(D.formulas)}
						<FunctionDocs />
						{richText(D.statsIntro)}
					</div>
					<SectionHeading>{D.availableTitle}</SectionHeading>
					<SectionHeading>{D.allAwards}</SectionHeading>
					<ul style={LIST_STYLE}>
						{state.variables.common.map((stat) => (
							<li key={stat}>
								<code>{stat}</code>: {myGetCol(stat)}
							</li>
						))}
					</ul>
					<SectionHeading>{D.normalOnly}</SectionHeading>
					<ul style={LIST_STYLE}>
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
						<SectionHeading>{D.playoffSeriesOnly}</SectionHeading>
						<ul style={LIST_STYLE}>
							{state.variables.playoffSeriesOnly.map((stat) => (
								<li key={stat}>
									<code>{stat}</code>: {myGetCol(stat)}
								</li>
							))}
						</ul>
						<SectionHeading>{D.achievementsTitle}</SectionHeading>
						{richText(D.achievements, {
							achievements: richLink(D.achievementsLink, "/achievements"),
						})}
						<SectionHeading>{D.elseTitle}</SectionHeading>
						{richText(D.elseText)}
					</div>
				</>
			) : null}
		</Stack>
	);
};
