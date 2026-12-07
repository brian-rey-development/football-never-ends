import { copy, fill } from "../../copy.ts";
import {
	Divider,
	Panel,
	StatGrid,
	Table,
	type Column,
	type Span,
	type StatItem,
	Text,
} from "@fne/ui";
import {
	type FootballProfile,
	type ProfileFit,
	type ProfileFitRow,
	starterReference,
} from "@fne/football";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import { helpers } from "../../util/helpers.ts";
import { money } from "../../components/domain/money.ts";

type SlotRow = ProfileFitRow & { slot: string };

// The panel is a third of the page, so the contract rides under the name on its own line instead of in a column beside the tier
const contractLine = (row: SlotRow) =>
	row.amount !== undefined && row.exp !== undefined ? (
		<Text tone="sub">
			{fill(copy.player.fit.contract, {
				amount: money(row.amount),
				exp: row.exp,
			})}
		</Text>
	) : null;

const columnsOf = (reference: number | undefined): Column<SlotRow>[] => [
	{
		key: "slot",
		label: copy.terms.pos.label,
		align: "left",
		slot: true,
		cell: (row) => row.slot,
	},
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		cell: (row) => (
			<>
				<a href={helpers.leagueUrl(["player", row.pid])}>{row.name}</a>
				<Text tone="sub">
					{fill(copy.players.shared.age, { age: row.age })}
					{row.injured ? copy.player.fit.injured : ""}
				</Text>
				{contractLine(row)}
			</>
		),
	},
	{
		key: "ability",
		label: copy.terms.ability.label,
		tip: copy.players.shared.slotTip,
		align: "left",
		cell: (row) => <RoleCell range={row} starterOvr={reference} />,
	},
];

const depthRank = (fit: ProfileFit) =>
	fit.rows.findIndex((row) => row.subject) + 1;

const capFact = (profile: FootballProfile): StatItem => {
	const { capSpace, capAfter } = profile.contract;
	if (capAfter !== undefined) {
		return { label: copy.player.fit.capSpaceAfter, value: money(capAfter) };
	}
	return {
		label: copy.terms.capSpace.label,
		value: capSpace !== undefined ? money(capSpace) : "",
	};
};

const startingSpots = (fit: ProfileFit) =>
	fill(
		fit.starters === 1
			? copy.player.fit.startingSpot
			: copy.player.fit.startingSpots,
		{ count: fit.starters },
	);

const fitContext = (fit: ProfileFit) =>
	fill(copy.player.fit.context, {
		region: fit.region,
		spots: startingSpots(fit),
	});

export const RosterFit = ({
	profile,
	fit,
	span,
}: {
	profile: FootballProfile;
	fit: ProfileFit;
	span?: Span;
}) => (
	<Panel
		// An outside player is slotted into the user's depth chart as a what-if, so the title says the fit is only potential
		title={
			fit.mine ? copy.terms.depthChart.label : copy.player.fit.potentialFit
		}
		span={span}
		meta={fitContext(fit)}
	>
		<Table
			columns={columnsOf(starterReference(fit.slotOvrs, fit.starters))}
			rows={fit.rows.map((row, i) => ({
				...row,
				slot: `${profile.pos}${i + 1}`,
			}))}
			rowKey={(row) => row.pid}
			isSubject={(row) => row.subject}
		/>
		<Divider />
		<StatGrid
			size="sm"
			columns={3}
			items={[
				{
					label: copy.player.fit.depthRank,
					value: fill(copy.player.fit.depthRankValue, {
						rank: depthRank(fit),
						total: fit.rows.length,
					}),
				},
				{
					label: copy.player.fit.projectedStarter,
					value:
						depthRank(fit) <= fit.starters
							? copy.player.fit.yes
							: copy.player.fit.no,
				},
				capFact(profile),
			]}
		/>
	</Panel>
);
