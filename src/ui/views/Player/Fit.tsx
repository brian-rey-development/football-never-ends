import { type Range } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import {
	Divider,
	Panel,
	StatGrid,
	TableShell,
	Tip,
	type Span,
	type StatItem,
	Text,
} from "@fne/ui";
import {
	type FootballProfile,
	type ProfileFit,
	type ProfileFitRow,
	gradeLabel,
	rangeLabel,
	starterReference,
} from "@fne/football";
import { gradeText, gradeTitle } from "../../util/gradeText.ts";
import { helpers } from "../../util/helpers.ts";
import { money } from "../../components/domain/money.ts";

// The letter answers who is better at a glance, the grey range keeps how sure the scouts are
export const SlotAbility = ({
	row,
	reference,
}: {
	row: Range;
	reference: number | undefined;
}) => {
	const range = rangeLabel(row);
	if (reference === undefined) {
		return <>{range}</>;
	}
	const grade = gradeLabel(row, reference);
	return (
		<span>
			<Tip
				tip={fill(copy.player.fit.slotGradeTip, {
					grade: gradeTitle(grade),
					reference,
				})}
			>
				<b className="ds-grade">{gradeText(grade)}</b>
			</Tip>{" "}
			<Text tone="muted">{range}</Text>
		</span>
	);
};

const FitRow = ({
	row,
	slot,
	reference,
}: {
	row: ProfileFitRow;
	slot: string;
	reference: number | undefined;
}) => (
	<tr className={row.subject ? "ds-subject" : undefined}>
		<td className="ds-left ds-slot">{slot}</td>
		<td className="ds-left">
			<a href={helpers.leagueUrl(["player", row.pid])}>{row.name}</a>
			<Text tone="sub">
				{fill(copy.players.shared.age, { age: row.age })}
				{row.injured ? copy.player.fit.injured : ""}
			</Text>
		</td>
		<td className="ds-left">
			<SlotAbility row={row} reference={reference} />
		</td>
		<td>
			{row.amount !== undefined ? money(row.amount) : ""}
			{row.exp !== undefined ? (
				<Text tone="sub">{fill(copy.player.fit.thru, { exp: row.exp })}</Text>
			) : null}
		</td>
	</tr>
);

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
		<TableShell>
			<thead>
				<tr>
					<th className="ds-left ds-slot">{copy.terms.pos.label}</th>
					<th className="ds-left">{copy.terms.player.label}</th>
					<th className="ds-left">
						<Tip tip={copy.players.shared.slotTip}>
							{copy.terms.ability.label}
						</Tip>
					</th>
					<th>{copy.terms.salary.label}</th>
				</tr>
			</thead>
			<tbody>
				{fit.rows.map((row, i) => (
					<FitRow
						key={row.pid}
						row={row}
						slot={`${profile.pos}${i + 1}`}
						reference={starterReference(fit.slotOvrs, fit.starters)}
					/>
				))}
			</tbody>
		</TableShell>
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
