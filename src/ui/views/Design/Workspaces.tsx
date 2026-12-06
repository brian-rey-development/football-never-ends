import { useState } from "react";
import {
	ActionLink,
	ActionRow,
	ActionRows,
	AddMark,
	CompactSelect,
	DropSlot,
	GroupBand,
	Icon,
	LineList,
	LineRow,
	Panel,
	PanelFoot,
	PickColumn,
	PickStrip,
	PlacedMark,
	RankShift,
	RoomCell,
	RoomHandle,
	RoomHead,
	RoomRow,
	SelectionBar,
	Sheet,
	Stack,
	SheetSection,
	TableShell,
	TaskCheck,
	TaskItem,
	TaskList,
	TaskRemove,
	Text,
	VisuallyHidden,
	Workspace,
	Button,
	type RoomColumn,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.designWorkspaces;
const MIX_FIRST = "100%";
const MIX_SECOND = "75%";
const SPAN = 5;

const HEAD: RoomColumn[] = [
	{
		key: "order",
		kind: "handle",
		label: <VisuallyHidden>{TEXT.columns.order}</VisuallyHidden>,
	},
	{ key: "rank", label: TEXT.columns.rank },
	{ key: "prospect", align: "left", label: TEXT.columns.prospect },
	{
		key: "consensus",
		label: TEXT.columns.consensus,
		tip: TEXT.columns.consensusTip,
	},
	{ key: "tier", align: "left", label: TEXT.tierLabel },
];

const PROSPECTS = [
	{ id: 1, name: "Marcus Hale", rank: 1, consensus: 3, shift: 2 },
	{ id: 2, name: "Dario Pena", rank: 2, consensus: 1, shift: -1 },
];

const BoardPanel = () => (
	<Panel title={TEXT.boardTitle} flush>
		<TableShell>
			<RoomHead columns={HEAD} />
			<tbody>
				<GroupBand over={false} mix={MIX_FIRST} span={SPAN}>
					<strong>{TEXT.tierOne}</strong>
					<Text tone="sub">{TEXT.tierCount}</Text>
				</GroupBand>
				{PROSPECTS.map((p) => (
					<RoomRow key={p.id}>
						<RoomHandle label={fill(TEXT.move, { name: p.name })} />
						<RoomCell>{p.rank}</RoomCell>
						<RoomCell align="left">{p.name}</RoomCell>
						<RoomCell>
							<RankShift rank={p.consensus} shift={p.shift} />
						</RoomCell>
						<RoomCell align="left">
							<CompactSelect aria-label={TEXT.tierLabel} defaultValue="1">
								<option value="1">{TEXT.tierOne}</option>
								<option value="2">{TEXT.tierTwo}</option>
							</CompactSelect>
						</RoomCell>
					</RoomRow>
				))}
				<GroupBand over mix={MIX_SECOND} span={SPAN}>
					<strong>{TEXT.tierTwo}</strong>
				</GroupBand>
				<DropSlot over={false} span={SPAN}>
					{TEXT.tierEmpty}
				</DropSlot>
			</tbody>
		</TableShell>
		<PanelFoot>
			<Text tone="muted">{TEXT.hint}</Text>
		</PanelFoot>
	</Panel>
);

const PoolPanel = () => (
	<Panel title={TEXT.poolTitle} flush>
		<SelectionBar label={TEXT.selected}>
			<Button variant="primary">{TEXT.addSelected}</Button>
		</SelectionBar>
		<TableShell>
			<tbody>
				{PROSPECTS.map((p, index) => (
					<RoomRow key={p.id} placed={index === 0} grab={index !== 0}>
						<RoomCell align="left">{p.name}</RoomCell>
						<RoomCell>
							{index === 0 ? (
								<PlacedMark label={fill(TEXT.onBoard, { name: p.name })} />
							) : (
								<AddMark
									label={fill(TEXT.add, { name: p.name })}
									onClick={() => undefined}
								/>
							)}
						</RoomCell>
					</RoomRow>
				))}
			</tbody>
		</TableShell>
	</Panel>
);

const Picks = () => (
	<Panel title={TEXT.picksTitle}>
		<PickStrip>
			<PickColumn
				mix={MIX_FIRST}
				round={fill(TEXT.round, { round: 1 })}
				number="1.12"
				status={<Text tone="sub">{TEXT.projected}</Text>}
			/>
			<PickColumn
				mix={MIX_SECOND}
				round={fill(TEXT.round, { round: 2 })}
				number="2.14"
				status={<Text tone="sub">{TEXT.projected}</Text>}
				from={fill(TEXT.from, { team: "DAL" })}
			/>
		</PickStrip>
	</Panel>
);

const Desk = () => {
	const [done, setDone] = useState(false);
	return (
		<Sheet>
			<SheetSection title={TEXT.mattersTitle}>
				<ActionRows>
					<ActionRow
						urgent
						icon={<Icon name="alert" />}
						title={TEXT.matterTitle}
						detail={TEXT.matterDetail}
						action={
							<ActionLink urgent href="#roster">
								{TEXT.matterAction}
							</ActionLink>
						}
					/>
				</ActionRows>
			</SheetSection>
			<SheetSection title={TEXT.tasksTitle}>
				<TaskList>
					<TaskItem>
						<TaskCheck checked={done} disabled={false} onChange={setDone}>
							{TEXT.taskOne}
						</TaskCheck>
						<TaskRemove
							label={fill(TEXT.taskDelete, { text: TEXT.taskOne })}
							disabled={false}
							onClick={() => undefined}
						/>
					</TaskItem>
				</TaskList>
			</SheetSection>
			<SheetSection title={TEXT.watchlistTitle}>
				<LineList>
					<LineRow>
						<span>{PROSPECTS[0]?.name}</span>
						<span>{PROSPECTS[0]?.rank}</span>
					</LineRow>
				</LineList>
			</SheetSection>
		</Sheet>
	);
};

export const Workspaces = () => (
	<Stack>
		<Picks />
		<Workspace wide>
			<BoardPanel />
			<PoolPanel />
		</Workspace>
		<Desk />
	</Stack>
);
