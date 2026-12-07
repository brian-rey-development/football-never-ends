import {
	Button,
	Checkbox,
	Cluster,
	DecisionFlowLayout,
	Dialog,
	Notice,
	SectionHeading,
	Stack,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richInline } from "../../util/richText.tsx";
import {
	useDeleteOldDataState,
	type Choice,
	type DeleteOldDataState,
} from "./useDeleteOldDataState.ts";

type StateProps = { state: DeleteOldDataState };

const GROUPS: {
	id: keyof typeof copy.deleteOldData.groups;
	choices: Choice[];
}[] = [
	{ id: "games", choices: ["boxScores", "teamStats", "teamHistory"] },
	{
		id: "players",
		choices: [
			"retiredPlayersUnnotable",
			"retiredPlayers",
			"playerStatsUnnotable",
			"playerStats",
		],
	},
	{ id: "news", choices: ["events"] },
];

const NOTABLE_KEPT: ReadonlySet<Choice> = new Set([
	"retiredPlayersUnnotable",
	"playerStatsUnnotable",
]);

const ChoiceNote = ({ choice }: { choice: Choice }) => {
	if (choice === "boxScores") {
		return (
			<Text tone="sub" as="p">
				<a href={helpers.leagueUrl(["settings"])}>
					{copy.deleteOldData.boxScoresLink}
				</a>
			</Text>
		);
	}
	return NOTABLE_KEPT.has(choice) ? (
		<Text tone="sub" as="p">
			{copy.deleteOldData.keepNotable}
		</Text>
	) : null;
};

const Group = ({
	group,
	state,
}: StateProps & { group: (typeof GROUPS)[number] }) => (
	<Stack gap="sm">
		<SectionHeading>{copy.deleteOldData.groups[group.id]}</SectionHeading>
		{group.choices.map((choice) => (
			<div key={choice}>
				<Checkbox
					label={copy.deleteOldData.choices[choice]}
					checked={state.checked[choice]}
					onChange={(value) => state.toggle(choice, value)}
				/>
				<ChoiceNote choice={choice} />
			</div>
		))}
	</Stack>
);

const Selection = ({ state }: StateProps) => (
	<Cluster>
		<Button variant="quiet" onClick={() => state.setAll(true)}>
			{copy.deleteOldData.selectAll}
		</Button>
		<Button variant="quiet" onClick={() => state.setAll(false)}>
			{copy.deleteOldData.clear}
		</Button>
	</Cluster>
);

const Confirmation = ({ state }: StateProps) => (
	<Dialog
		open={state.confirming}
		onClose={() => state.setConfirming(false)}
		dismissible={!state.deleting}
		title={copy.deleteOldData.dialog.title}
		footer={
			<>
				<Button
					busy={state.deleting}
					onClick={() => state.setConfirming(false)}
				>
					{copy.deleteOldData.dialog.cancel}
				</Button>
				<Button
					variant="danger"
					busy={state.deleting}
					onClick={() => void state.submit()}
				>
					{state.deleting
						? copy.deleteOldData.deleting
						: copy.deleteOldData.dialog.confirm}
				</Button>
			</>
		}
	>
		<Stack gap="sm">
			<Text tone={undefined} as="p">
				{copy.deleteOldData.dialog.lead}
			</Text>
			<ul>
				{state.picked.map((choice) => (
					<li key={choice}>{copy.deleteOldData.choices[choice]}</li>
				))}
			</ul>
			<Text tone="worse" as="p">
				{richInline(copy.deleteOldData.warning)}
			</Text>
		</Stack>
	</Dialog>
);

const DeleteOldData = () => {
	const state = useDeleteOldDataState();
	return (
		<>
			<DecisionFlowLayout
				header={{
					title: copy.deleteOldData.title,
					context: copy.deleteOldData.details,
				}}
				title={copy.deleteOldData.panel}
				actions={
					<Button
						variant="danger"
						disabled={state.picked.length === 0}
						reason={copy.deleteOldData.unavailable.noneSelected}
						onClick={() => state.setConfirming(true)}
					>
						{copy.deleteOldData.submit}
					</Button>
				}
			>
				<Stack gap="lg">
					<Text tone="sub" as="p">
						{copy.deleteOldData.intro}
					</Text>
					<Selection state={state} />
					{GROUPS.map((group) => (
						<Group key={group.id} group={group} state={state} />
					))}
					<Notice tone="danger">
						{richInline(copy.deleteOldData.warning)}
					</Notice>
				</Stack>
			</DecisionFlowLayout>
			<Confirmation state={state} />
		</>
	);
};

export default DeleteOldData;
