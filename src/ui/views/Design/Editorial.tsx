import { generate } from "facesjs";
import { useMemo } from "react";
import { Grid, Panel, Table } from "@fne/ui";
import { wireColumns } from "../News/Story.tsx";
import { copy } from "../../copy.ts";
import type { Story, WireTeam } from "../News/model.ts";

const team = (
	abbrev: string,
	region: string,
	name: string,
	colors: [string, string, string],
): WireTeam => ({
	abbrev,
	region,
	name,
	colors,
	imgURL: `/img/logos-primary/${abbrev}.svg`,
	imgURLSmall: `/img/logos-secondary/${abbrev}.svg`,
	jersey: "",
});

const TEAMS = [
	team("ATL", "Atlanta", "Gold Club", ["#5c4a99", "#f0e81c", "#211e1e"]),
	team("CHI", "Chicago", "Whirlwinds", ["#ef670a", "#caeaf9", "#d6ccc2"]),
	team("DEN", "Denver", "High", ["#216fb2", "#c0de2b", "#8d8c8c"]),
];

const story = (overrides: Partial<Story>): Story =>
	({
		eid: 1,
		season: 2026,
		score: 20,
		tid: 0,
		tids: [0],
		pids: [1],
		text: "",
		...overrides,
	}) as Story;

const EXAMPLES: { id: string; label: string; stories: Partial<Story>[] }[] = [
	{
		id: "injury",
		label: copy.designEditorial.injury,
		stories: [
			{
				type: "injured",
				text: "QB Craig Alexander was injured! (Sprained ankle, out for 2 weeks)",
			},
		],
	},
	{
		id: "game",
		label: copy.designEditorial.game,
		stories: [
			{
				type: "playerFeat",
				tid: 1,
				tids: [1],
				text: 'Dan Fox had <a href="/l/1/game_log/CHI/2026/7">6 sacks</a> in a 27-14 win over the High.',
			},
		],
	},
	{
		id: "trade",
		label: copy.designEditorial.trade,
		stories: [
			{
				type: "trade",
				tid: undefined,
				tids: [0, 2],
				wire: {
					contract: undefined,
					trade: [
						{ tid: 0, assets: [{ round: 1, season: 2027, originalTid: 0 }] },
						{ tid: 2, assets: [{ pid: 1, name: "Craig Alexander" }] },
					],
				},
			},
		],
	},
	{
		id: "signing",
		label: copy.designEditorial.signing,
		stories: [
			{
				type: "freeAgent",
				tid: 2,
				tids: [2],
				wire: { contract: { amount: 18500, exp: 2029 }, trade: undefined },
			},
		],
	},
	{
		id: "retirement",
		label: copy.designEditorial.retirement,
		stories: [{ type: "retired" }],
	},
	{
		id: "draft",
		label: copy.designEditorial.draft,
		stories: [{ type: "draft", tid: 1, tids: [1] }],
	},
	{
		id: "playoffs",
		label: copy.designEditorial.playoffs,
		stories: [{ type: "madePlayoffs", tid: 2 }],
	},
	{
		id: "team",
		label: copy.designEditorial.team,
		stories: [
			{ type: "injured", eid: 2 },
			{ type: "injured", eid: 3 },
		],
	},
];

const PLAYERS = [
	{ name: "Craig Alexander", pos: "QB" },
	{ name: "Dan Fox", pos: "DE" },
	{ name: "Marcus Hale", pos: "WR" },
];

// Development catalog of the wire's stories, one block per kind of story, filled from simulated stories
export const Editorial = () => {
	const faces = useMemo(() => PLAYERS.map(() => generate()), []);
	const ctx = { teams: TEAMS, events: [] };
	return (
		<Grid>
			{EXAMPLES.map(({ id, label, stories }, i) => {
				const player = PLAYERS[i % PLAYERS.length]!;
				const item = {
					key: id,
					stories: stories.map((overrides) =>
						story({
							p: { ...player, face: faces[i % faces.length] },
							...overrides,
						}),
					),
				};
				return (
					<Panel key={id} title={label} span={12} flush>
						<Table
							columns={wireColumns(ctx)}
							rows={[item]}
							rowKey={(row) => row.key}
						/>
					</Panel>
				);
			})}
		</Grid>
	);
};
