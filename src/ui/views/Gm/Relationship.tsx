import type { View } from "@fne/contract";
import { EmptyState, Grid, Panel, StatGrid, Timeline, Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { playerUrl } from "../../util/links.ts";
import { weekLabel } from "./labels.ts";
import { Meetings } from "./Meetings.tsx";

type Props = Pick<View<"gm">, "relationship" | "gm" | "meetings" | "team">;
type Memory = Props["relationship"]["rows"][number];
type Kind = Exclude<Memory["kind"], "meeting">;

const TITLE: Record<Kind, string> = copy.gm.relationship.kinds;

const COUNT_LABEL: Record<Kind, string> = copy.gm.relationship.counts;

const KINDS = Object.keys(TITLE) as Kind[];

const pickText = (pick: Memory["picks"][number]) =>
	fill(copy.gm.relationship.pick, { season: pick.season, round: pick.round });

const PlayerLinks = ({ players }: { players: Memory["players"] }) => (
	<>
		{players.map(({ pid, name }, i) => (
			<span key={pid}>
				{i > 0 ? ", " : null}
				<a href={playerUrl(pid)}>{name}</a>
			</span>
		))}
	</>
);

const Detail = ({ memory }: { memory: Memory }) => {
	const { players, picks } = memory;
	const injury = memory.injury?.replace(/^the /, "");
	return (
		<Text tone="sub">
			<PlayerLinks players={players} />
			{players.length > 0 && picks.length > 0 ? ", " : null}
			{picks.map(pickText).join(", ")}
			{injury
				? `${players.length + picks.length > 0 ? ", " : ""}${injury}`
				: null}
		</Text>
	);
};

const memoryItem = (memory: Memory, i: number) => ({
	key: `${memory.season}-${memory.week}-${i}`,
	when: memory.season,
	content: (
		<>
			<p>{TITLE[memory.kind]}</p>
			<Detail memory={memory} />
			<Text tone="sub">{weekLabel(memory.week)}</Text>
		</>
	),
});

const countItems = (rows: Memory[]) =>
	KINDS.map((kind) => ({
		label: COUNT_LABEL[kind],
		value: rows.filter((row) => row.kind === kind).length,
	}));

const Deals = ({ rows }: { rows: Memory[] }) =>
	rows.length === 0 ? (
		<Panel title={copy.gm.relationship.title} span={12}>
			<EmptyState>{copy.gm.relationship.empty}</EmptyState>
		</Panel>
	) : (
		<>
			<Panel title={copy.gm.relationship.title} span={7}>
				<Timeline
					label={copy.gm.relationship.timelineLabel}
					items={rows.map(memoryItem)}
				/>
			</Panel>
			<Panel title={copy.gm.relationship.together} span={5}>
				<StatGrid size="sm" columns={2} items={countItems(rows)} />
			</Panel>
		</>
	);

export const Relationship = ({ relationship, gm, meetings, team }: Props) => (
	<Grid>
		<Meetings
			gm={gm}
			meetings={meetings}
			teamName={team ? `${team.region} ${team.name}` : undefined}
		/>
		<Deals rows={relationship.rows} />
	</Grid>
);
