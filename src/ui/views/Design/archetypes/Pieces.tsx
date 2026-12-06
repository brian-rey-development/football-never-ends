import {
	Button,
	Grid,
	GridColumn,
	Metric,
	Panel,
	RangeEstimate,
	Stack,
	UndoToast,
} from "@fne/ui";
import { copy } from "../../../copy.ts";

const TEXT = copy.designArchetypes.pieces;
const UNDO_DELAY_MS = 600;

const undoLater = () =>
	new Promise<boolean>((resolve) =>
		setTimeout(() => resolve(true), UNDO_DELAY_MS),
	);

// The pieces the archetypes share, each alone: a metric with its context, an estimate with its doubt, a blocked action that says why, and an immediate action that offers its own undo
export const PiecesExample = () => (
	<Grid>
		<GridColumn span={4}>
			<Panel title={TEXT.metric}>
				<Metric
					label={TEXT.passing}
					value="248.4"
					rank={{ rank: 8, count: 32, group: TEXT.teams }}
					average={{ diff: 18.2, text: "+18.2", higherIsBetter: true }}
				/>
			</Panel>
		</GridColumn>
		<GridColumn span={4}>
			<Panel title={TEXT.estimate}>
				<RangeEstimate
					range={[64, 84]}
					likely={78}
					step={1}
					domain={[40, 100]}
					ticks={[40, 50, 60, 70, 80, 90, 100]}
					rangeLabel={TEXT.estimatedRange}
					confidence={TEXT.confidence}
				/>
			</Panel>
		</GridColumn>
		<GridColumn span={4}>
			<Panel title={TEXT.actions}>
				<Stack gap="md">
					<Button
						variant="primary"
						disabled
						reason={{
							text: TEXT.noCap,
							fix: { href: "#cap", label: TEXT.reviewCap },
						}}
					>
						{TEXT.submit}
					</Button>
					<UndoToast action={TEXT.addAction} onUndo={undoLater}>
						{TEXT.added}
					</UndoToast>
				</Stack>
			</Panel>
		</GridColumn>
	</Grid>
);
