import type { View } from "@fne/contract";
import {
	Button,
	ButtonLink,
	EmptyState,
	KeyValues,
	Metric,
	OverviewLayout,
	Panel,
	Stack,
	Text,
	TextLink,
	type StatItem,
} from "@fne/ui";
import { copy, fill } from "../copy.ts";
import { helpers } from "../util/helpers.ts";
import { playerUrl } from "../util/links.ts";

type Props = View<"allStar">;
type Game = NonNullable<Props["game"]>;

const TEXT = copy.allStar;

const formatOf = (type: Props["allStarType"]) =>
	type === "top" ? TEXT.formats.top : TEXT.formats.byConf;

const statusOf = ({ game, nextGameIsAllStar }: Props) => {
	if (game?.gid !== undefined) {
		return TEXT.status.played;
	}
	return nextGameIsAllStar ? TEXT.status.upcoming : TEXT.status.none;
};

const selectedOf = (game: Game) => game.sizes[0] + game.sizes[1];

const WatchButton = ({ props }: { props: Props }) => {
	if (props.nextGameIsAllStar) {
		return (
			<ButtonLink
				variant="primary"
				href={helpers.leagueUrl(["daily_schedule"])}
			>
				{TEXT.watch.button}
			</ButtonLink>
		);
	}
	const played = props.game?.gid !== undefined;
	return (
		<Button
			variant="primary"
			disabled
			reason={{
				text: played ? TEXT.watch.played : TEXT.watch.notNext,
				fix: {
					href: helpers.leagueUrl(["schedule"]),
					label: TEXT.watch.schedule,
				},
			}}
		>
			{TEXT.watch.button}
		</Button>
	);
};

const scoreText = ({
	score,
	teamNames,
}: Game & { score: [number, number] }) => {
	const [first, second] = score;
	const [nameFirst, nameSecond] = teamNames;
	const firstWon = first >= second;
	return fill(TEXT.game.scoreValue, {
		winner: firstWon ? nameFirst : nameSecond,
		winnerPts: firstWon ? first : second,
		loser: firstWon ? nameSecond : nameFirst,
		loserPts: firstWon ? second : first,
	});
};

const resultOf = (game: Game, season: number): StatItem[] => {
	const { score, gid, mvp } = game;
	if (!score || gid === undefined) {
		return [];
	}
	return [
		{
			label: TEXT.game.score,
			value: (
				<TextLink
					href={helpers.leagueUrl(["game_log", "special", season, gid])}
				>
					{scoreText({ ...game, score })}
				</TextLink>
			),
		},
		...(mvp
			? [
					{
						label: TEXT.game.mvp,
						value: <TextLink href={playerUrl(mvp.pid)}>{mvp.name}</TextLink>,
					},
				]
			: []),
	];
};

const rosterOf = (game: Game): StatItem[] => [
	{
		label: TEXT.game.teams,
		value: fill(TEXT.game.teamsValue, {
			first: game.teamNames[0],
			second: game.teamNames[1],
		}),
	},
	{
		label: TEXT.game.players,
		value: fill(TEXT.game.playersValue, {
			first: game.sizes[0],
			second: game.sizes[1],
		}),
	},
	{ label: TEXT.game.replacements, value: game.replacements },
];

const GamePanel = ({
	game,
	season,
}: {
	game: Game | undefined;
	season: number;
}) =>
	game ? (
		<Panel title={TEXT.game.panel}>
			<KeyValues items={[...rosterOf(game), ...resultOf(game, season)]} />
		</Panel>
	) : (
		<Panel title={TEXT.game.panel}>
			<Stack gap="xs">
				<EmptyState>{TEXT.game.empty}</EmptyState>
				<Text tone="sub" as="p">
					{TEXT.game.emptyNote}
				</Text>
			</Stack>
		</Panel>
	);

const LINKS = [
	{ ...TEXT.links.teams, path: ["all_star", "teams"] as const },
	{ ...TEXT.links.history, path: ["all_star", "history"] as const },
];

const Links = () => (
	<Panel title={TEXT.links.panel}>
		<Stack gap="md">
			{LINKS.map((link) => (
				<Stack key={link.title} gap="xs">
					<TextLink href={helpers.leagueUrl(link.path)}>{link.link}</TextLink>
					<Text tone="sub" as="p">
						{link.text}
					</Text>
				</Stack>
			))}
		</Stack>
	</Panel>
);

const none = (game: Game | undefined, value: (game: Game) => number) =>
	game ? value(game) : TEXT.none;

const AllStar = (props: Props) => (
	<OverviewLayout
		header={{
			title: TEXT.title,
			context: fill(TEXT.context, { season: props.season }),
			actions: <WatchButton props={props} />,
		}}
		figures={[
			<Metric
				key="status"
				label={TEXT.figures.status}
				value={statusOf(props)}
			/>,
			<Metric
				key="format"
				label={TEXT.figures.format}
				value={formatOf(props.allStarType)}
			/>,
			<Metric
				key="selected"
				label={TEXT.figures.selected}
				value={none(props.game, selectedOf)}
			/>,
			<Metric
				key="yours"
				label={TEXT.figures.yours}
				value={none(props.game, (game) => game.yours)}
			/>,
		]}
		main={<GamePanel game={props.game} season={props.season} />}
		side={<Links />}
	/>
);

export default AllStar;
