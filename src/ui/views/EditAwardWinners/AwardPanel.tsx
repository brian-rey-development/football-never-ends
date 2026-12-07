import type { View } from "@fne/contract";
import { POSITIONS } from "@fne/football";
import {
	Button,
	FormField,
	FormGrid,
	SectionHeading,
	Select,
	Stack,
	Text,
} from "@fne/ui";
import { formatPlayerAwardName } from "../../../common/awards.ts";
import SelectMultiple from "../../components/SelectMultiple/index.tsx";
import { copy, fill } from "../../copy.ts";
import { optionLabel, tidOf } from "./labels.ts";
import {
	winnersOf,
	type AwardRef,
	type MyPlayer,
	type SetWinnerArgs,
	type Winner,
} from "./model.ts";

const COPY = copy.editAwardWinners;

type Roster = Pick<
	View<"editAwardWinners">,
	"abbrevsByTid" | "confs" | "divs" | "players"
> & { playersByPid: Record<number, MyPlayer> };

type Props = Roster & {
	target: AwardRef;
	disabled: boolean;
	onAdd: (target: AwardRef) => void;
	onSet: (args: SetWinnerArgs) => void;
};

type RowProps = Props & { winner: Winner; index: number };

const PlayerPicker = ({ winner, index, ...props }: RowProps) => {
	const { target, players, playersByPid, abbrevsByTid, disabled, onSet } =
		props;
	const p = winner?.pid === undefined ? undefined : playersByPid[winner.pid];
	const label = fill(COPY.player, { n: index + 1 });
	const context = {
		award: target.award,
		winners: winnersOf(target),
		abbrevsByTid,
	};
	return (
		<FormField label={label}>
			<SelectMultiple
				ariaLabel={label}
				disabled={disabled}
				options={players}
				value={p ?? null}
				getOptionLabel={(option) => optionLabel(option, winner, context)}
				getOptionValue={(option) => String(option.pid)}
				onChange={(next) => {
					const chosen = next ?? undefined;
					onSet({
						...target,
						p: chosen,
						playerIndex: index,
						pos: winner?.pos,
						tid: tidOf(chosen, winner, target.award),
					});
				}}
			/>
		</FormField>
	);
};

const PositionPicker = ({ winner, index, ...props }: RowProps) => {
	const { target, playersByPid, disabled, onSet } = props;
	const p = winner?.pid === undefined ? undefined : playersByPid[winner.pid];
	return (
		<FormField label={COPY.position}>
			<Select
				aria-label={COPY.position}
				value={winner?.pos}
				disabled={disabled}
				onChange={(event) =>
					onSet({
						...target,
						p,
						playerIndex: index,
						pos: event.target.value,
						tid: tidOf(p, winner, target.award),
					})
				}
			>
				{POSITIONS.map((pos) => (
					<option key={pos} value={pos}>
						{pos}
					</option>
				))}
			</Select>
		</FormField>
	);
};

const WinnerRow = (props: RowProps) =>
	props.target.teamIndex !== undefined && props.winner?.pos !== undefined ? (
		<FormGrid columns={2}>
			<PositionPicker {...props} />
			<PlayerPicker {...props} />
		</FormGrid>
	) : (
		<PlayerPicker {...props} />
	);

const groupName = ({ target, confs, divs }: Props) => {
	const group = target.award.group;
	if (!group || group.type === "playoffSeries") {
		return undefined;
	}
	return group.type === "conf" ? confs[group.cid]?.name : divs[group.did]?.name;
};

// One award of the form, set apart by its heading and a hairline, since the whole form is one panel
export const AwardPanel = (props: Props) => {
	const { target, onAdd } = props;
	const group = groupName(props);
	return (
		<Stack gap="sm">
			<SectionHeading>
				{formatPlayerAwardName({
					name: target.award.name,
					numTeams: target.award.numTeams,
					rank: (target.teamIndex ?? 0) + 1,
				})}
			</SectionHeading>
			{group ? (
				<Text tone="sub" as="p">
					{group}
				</Text>
			) : null}
			{winnersOf(target).map((winner, index) => (
				<WinnerRow key={index} {...props} winner={winner} index={index} />
			))}
			<div>
				<Button onClick={() => onAdd(target)}>{COPY.addPlayer}</Button>
			</div>
		</Stack>
	);
};
