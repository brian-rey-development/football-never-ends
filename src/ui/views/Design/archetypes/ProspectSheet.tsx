import {
	Button,
	Cluster,
	CompactSelect,
	LabeledField,
	RangeEstimate,
	SectionHeading,
	SheetHead,
	SideSheet,
	Stack,
	StatGrid,
	Text,
	TextButton,
	TextLink,
	TierTrack,
} from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
import type { Prospect } from "./data.ts";

const TEXT = copy.designArchetypes.sheet;
const DOMAIN = [40, 100] as const;
const TICKS = [40, 50, 60, 70, 80, 90, 100];
const STEP = 5;
const ROLE_STEPS = 5;

const rowOf = (pid: number) =>
	document.querySelector<HTMLElement>(`tr[data-row="${pid}"]`);

const Ranking = ({ prospect, rank }: { prospect: Prospect; rank: number }) => {
	const shift = prospect.consensus - rank;
	return (
		<Stack gap="sm">
			<StatGrid
				size="sm"
				columns={3}
				items={[
					{
						label: TEXT.yourRank,
						value: rank > 0 ? `#${rank}` : TEXT.unranked,
					},
					{ label: TEXT.consensus, value: `#${prospect.consensus}` },
					{ label: TEXT.projection, value: fill(TEXT.round, { round: 1 }) },
				]}
			/>
			{rank > 0 && shift !== 0 ? (
				<Text tone={shift > 0 ? "better" : "worse"}>
					{fill(shift > 0 ? TEXT.above : TEXT.below, { n: Math.abs(shift) })}
				</Text>
			) : null}
		</Stack>
	);
};

const Assessment = ({ prospect }: { prospect: Prospect }) => (
	<Stack gap="sm">
		<SectionHeading>{TEXT.assessment}</SectionHeading>
		<Text tone="sub">{TEXT.role}</Text>
		<strong>{TEXT.roleValue}</strong>
		<TierTrack
			steps={ROLE_STEPS}
			likely={1}
			range={[1, 2]}
			ends={[TEXT.fringe, TEXT.elite]}
			label={TEXT.roleLabel}
		/>
		<SectionHeading>{TEXT.potential}</SectionHeading>
		<RangeEstimate
			range={prospect.range}
			likely={prospect.likely}
			step={STEP}
			domain={DOMAIN}
			ticks={TICKS}
			rangeLabel={TEXT.estimatedRange}
			confidence={TEXT.confidence}
		/>
		<TextLink href="#report">{TEXT.fullReport}</TextLink>
	</Stack>
);

const BoardControls = () => (
	<Stack gap="sm">
		<Cluster spread>
			<SectionHeading>{TEXT.board}</SectionHeading>
			<Text tone="better">{TEXT.onBoard}</Text>
		</Cluster>
		<LabeledField label={TEXT.tier}>
			<CompactSelect block defaultValue="1">
				<option value="1">{fill(TEXT.tierName, { n: 1 })}</option>
				<option value="2">{fill(TEXT.tierName, { n: 2 })}</option>
			</CompactSelect>
		</LabeledField>
		<Cluster spread>
			<SectionHeading>{TEXT.notes}</SectionHeading>
			<TextButton>{TEXT.addNote}</TextButton>
		</Cluster>
		<Text tone="muted">{TEXT.noNotes}</Text>
	</Stack>
);

// The prospect sheet of the user's concept: who the player is, how the scouts rate him, then the board controls, which save as they change, so the close button is the only way out
export const ProspectSheet = ({
	prospect,
	rank,
	onClose,
}: {
	prospect: Prospect;
	rank: number;
	onClose: () => void;
}) => (
	<SideSheet
		open
		onClose={onClose}
		label={prospect.name}
		title={TEXT.title}
		returnFocus={() => rowOf(prospect.pid)}
	>
		<Stack gap="lg">
			<SheetHead
				title={prospect.name}
				facts={[
					{ label: TEXT.position, value: prospect.pos },
					{ label: TEXT.school, value: prospect.school },
					{ label: TEXT.classOf, value: "2026" },
				]}
			/>
			<Ranking prospect={prospect} rank={rank} />
			<Assessment prospect={prospect} />
			<BoardControls />
			<Button variant="danger">{TEXT.remove}</Button>
		</Stack>
	</SideSheet>
);
