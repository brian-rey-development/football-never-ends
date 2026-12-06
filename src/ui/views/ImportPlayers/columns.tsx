import {
	Button,
	Checkbox,
	NumberField,
	Select,
	Cluster,
	VisuallyHidden,
	type Column,
} from "@fne/ui";
import { PLAYER } from "../../../common/constants.ts";
import { copy, fill } from "../../copy.ts";
import {
	ageOf,
	agesOf,
	hasContract,
	nameOf,
	ratingsOf,
	type Destination,
	type ImportRow,
} from "./model.ts";
import type { ImportPlayersState } from "./useImportPlayersState.ts";

export type Listed = { row: ImportRow; n: number };

type Context = {
	state: ImportPlayersState;
	destinations: Destination[];
	showRatings: boolean;
	currency: { prefix: string; suffix: string };
};

const MAX_AMOUNT = Number.MAX_SAFE_INTEGER;
const AMOUNT_DECIMALS = 3;
const MAX_YEAR = 9999;

type YearProps = {
	label: string;
	value: string;
	onChange: (value: string) => void;
};

const YearField = ({ label, value, onChange }: YearProps) => (
	<NumberField
		label={label}
		value={value}
		min={0}
		max={MAX_YEAR}
		onChange={onChange}
	/>
);

const AgeCell = ({ row, context }: { row: ImportRow; context: Context }) => (
	<Select
		aria-label={fill(copy.importPlayers.rowLabel, {
			field: copy.terms.age.label,
			name: nameOf(row),
		})}
		value={row.season}
		onChange={(e) =>
			context.state.update(row.id, { season: Number(e.target.value) })
		}
	>
		{agesOf(row).map(({ season, age }) => (
			<option key={season} value={season}>
				{age}
			</option>
		))}
	</Select>
);

const TeamCell = ({ row, context }: { row: ImportRow; context: Context }) => (
	<Cluster>
		<Select
			aria-label={fill(copy.importPlayers.rowLabel, {
				field: copy.terms.team.label,
				name: nameOf(row),
			})}
			value={row.tid}
			onChange={(e) =>
				context.state.update(row.id, { tid: Number(e.target.value) })
			}
		>
			{context.destinations.map(({ tid, name }) => (
				<option key={tid} value={tid}>
					{name}
				</option>
			))}
		</Select>
		{row.tid === PLAYER.UNDRAFTED ? (
			<YearField
				label={fill(copy.importPlayers.rowLabel, {
					field: copy.importPlayers.columns.draftYear,
					name: nameOf(row),
				})}
				value={row.draftYear}
				onChange={(draftYear) => context.state.update(row.id, { draftYear })}
			/>
		) : null}
	</Cluster>
);

const ContractCell = ({ row, context }: { row: ImportRow; context: Context }) =>
	hasContract(row) ? (
		<NumberField
			label={fill(copy.importPlayers.rowLabel, {
				field: copy.terms.contract.label,
				name: nameOf(row),
			})}
			value={row.contractAmount}
			min={0}
			max={MAX_AMOUNT}
			decimals={AMOUNT_DECIMALS}
			prefix={context.currency.prefix}
			suffix={context.currency.suffix}
			onChange={(contractAmount) =>
				context.state.update(row.id, { contractAmount })
			}
		/>
	) : null;

const ExpCell = ({ row, context }: { row: ImportRow; context: Context }) =>
	hasContract(row) ? (
		<YearField
			label={fill(copy.importPlayers.rowLabel, {
				field: copy.terms.through.label,
				name: nameOf(row),
			})}
			value={row.contractExp}
			onChange={(contractExp) => context.state.update(row.id, { contractExp })}
		/>
	) : null;

export const importColumns = (context: Context): Column<Listed>[] => [
	{
		key: "n",
		label: copy.importPlayers.columns.number,
		ascendingFirst: true,
		cell: ({ n }) => n,
		sortValue: ({ n }) => n,
	},
	{
		key: "player",
		...copy.terms.player,
		align: "left",
		fill: true,
		ascendingFirst: true,
		cell: ({ row }) => (
			<Checkbox
				label={nameOf(row)}
				checked={row.picked}
				onChange={(picked) => context.state.update(row.id, { picked })}
			/>
		),
		sortValue: ({ row }) => nameOf(row),
	},
	{
		key: "clone",
		label: <VisuallyHidden>{copy.importPlayers.clone}</VisuallyHidden>,
		cell: ({ row }) => (
			<Button
				disabled={context.state.busy}
				onClick={() => context.state.clone(row.id)}
			>
				{copy.importPlayers.clone}
			</Button>
		),
	},
	{
		key: "pos",
		...copy.terms.pos,
		align: "left",
		ascendingFirst: true,
		cell: ({ row }) => ratingsOf(row).pos,
		sortValue: ({ row }) => ratingsOf(row).pos,
	},
	...(context.showRatings
		? [
				{
					key: "ovr",
					label: copy.importPlayers.columns.ovr,
					cell: ({ row }: Listed) => ratingsOf(row).ovr,
					sortValue: ({ row }: Listed) => ratingsOf(row).ovr,
				},
				{
					key: "pot",
					label: copy.importPlayers.columns.pot,
					cell: ({ row }: Listed) => ratingsOf(row).pot,
					sortValue: ({ row }: Listed) => ratingsOf(row).pot,
				},
			]
		: []),
	{
		key: "age",
		...copy.terms.age,
		cell: ({ row }) => <AgeCell row={row} context={context} />,
		sortValue: ({ row }) => ageOf(row),
	},
	{
		key: "team",
		...copy.terms.team,
		align: "left",
		cell: ({ row }) => <TeamCell row={row} context={context} />,
		sortValue: ({ row }) => row.tid,
	},
	{
		key: "contract",
		...copy.terms.contract,
		cell: ({ row }) => <ContractCell row={row} context={context} />,
		sortValue: ({ row }) =>
			hasContract(row) ? Number.parseFloat(row.contractAmount) : undefined,
	},
	{
		key: "exp",
		...copy.terms.through,
		cell: ({ row }) => <ExpCell row={row} context={context} />,
		sortValue: ({ row }) =>
			hasContract(row) ? Number.parseInt(row.contractExp) : undefined,
	},
];
