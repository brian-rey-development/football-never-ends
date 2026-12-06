import {
	Button,
	Checkbox,
	Cluster,
	Notice,
	Page,
	PageHeader,
	Panel,
	Stack,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richInline } from "../../util/richText.tsx";
import {
	CHOICES,
	useDeleteOldDataState,
	type Choice,
	type DeleteOldDataState,
} from "./useDeleteOldDataState.ts";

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

const Choices = ({ state }: { state: DeleteOldDataState }) => (
	<Stack gap="sm">
		{CHOICES.map((choice) => (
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

const Selection = ({ state }: { state: DeleteOldDataState }) => (
	<Cluster>
		<Button variant="quiet" onClick={() => state.setAll(true)}>
			{copy.deleteOldData.selectAll}
		</Button>
		<Button variant="quiet" onClick={() => state.setAll(false)}>
			{copy.deleteOldData.clear}
		</Button>
	</Cluster>
);

const DeleteOldData = () => {
	const state = useDeleteOldDataState();
	return (
		<Page narrow>
			<PageHeader
				title={copy.deleteOldData.title}
				meta={copy.deleteOldData.details}
			/>
			<Panel
				title={copy.deleteOldData.panel}
				actions={<Selection state={state} />}
			>
				<Stack>
					<p>{copy.deleteOldData.intro}</p>
					<Choices state={state} />
					<Notice tone="danger">
						{richInline(copy.deleteOldData.warning)}
					</Notice>
					<div>
						<Button
							variant="danger"
							disabled={state.deleting}
							onClick={() => void state.submit()}
						>
							{state.deleting
								? copy.deleteOldData.deleting
								: copy.deleteOldData.submit}
						</Button>
					</div>
				</Stack>
			</Panel>
		</Page>
	);
};

export default DeleteOldData;
