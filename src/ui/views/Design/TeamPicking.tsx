import { useState } from "react";
import { Panel, Stack, TeamGrid, TeamHero, type TeamSection } from "@fne/ui";
import { TEAMS } from "./fixtures.ts";
import { copy } from "../../copy.ts";

const TEXT = copy.designComponents.teamPicking;

const choiceOf = (id: number, key: string) => {
	const team = TEAMS[key]!;
	return { id, name: `${team.region} ${team.name}`, mark: team };
};

const SECTIONS: TeamSection[] = [
	{
		label: TEXT.sections.afc,
		groups: [{ label: TEXT.groups.east, teams: [choiceOf(0, "atl")] }],
	},
	{
		label: TEXT.sections.nfc,
		groups: [
			{
				label: TEXT.groups.west,
				teams: [choiceOf(1, "bos"), choiceOf(2, "exp")],
			},
		],
	},
];

const ALL = SECTIONS.flatMap((s) => s.groups.flatMap((g) => g.teams));

export const TeamPicking = () => {
	const [picked, setPicked] = useState(0);
	const choice = ALL.find((t) => t.id === picked) ?? ALL[0]!;
	return (
		<Panel title={TEXT.title} meta={TEXT.meta} span={6}>
			<Stack gap="lg">
				<TeamHero
					team={choice.mark}
					name={choice.name}
					facts={[
						{ label: TEXT.conference, value: TEXT.sections.afc },
						{ label: TEXT.division, value: TEXT.groups.east },
						{ label: TEXT.market, value: TEXT.marketValue },
					]}
				/>
				<TeamGrid
					label={TEXT.label}
					sections={SECTIONS}
					value={picked}
					onChange={setPicked}
				/>
			</Stack>
		</Panel>
	);
};
