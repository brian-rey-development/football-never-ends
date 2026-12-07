import {
	Button,
	Checkbox,
	Cluster,
	FieldGroup,
	FormField,
	Icon,
	Menu,
	type MenuItem,
	NumberField,
	Select,
	Stack,
	TextField,
} from "@fne/ui";
import { POSITIONS } from "@fne/football";
import {
	NOT_REAL_POSITIONS_AWARDS,
	TEAM_AWARD_INFO,
} from "../../../common/constants.ts";
import { HelpPopover } from "../../components/HelpPopover.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richText } from "../../util/richText.tsx";
import type { EditingState } from "./editingState.ts";

export {
	awardSettingToEditingState,
	editingStatesToAwards,
	type EditingState,
} from "./editingState.ts";

const T = copy.awardSettings.editSettings;
const OPOY_FORMULA_NAME = T.opoyName;
const opoyValues = { name: OPOY_FORMULA_NAME };

type Option<Key> = { key: Key; text: string };

const GROUPS: Option<EditingState["group"]>[] = [
	{ key: "league", text: T.groups.league },
	{ key: "conf", text: T.groups.conf },
	{ key: "div", text: T.groups.div },
];

const SHOW_STATS: Option<EditingState["showStats"]>[] = [
	{ key: "overall", text: T.showStats.overall },
	{ key: "defense", text: T.showStats.defense },
	{ key: "blocking", text: T.showStats.blocking },
];

const ACT_AS: Option<EditingState["actAs"]>[] = [
	{ key: "mvp", text: T.actAsOptions.mvp },
	{ key: "roy", text: T.actAsOptions.roy },
	{ key: "opoy", text: T.actAsOptions.opoy },
	{ key: "none", text: T.actAsOptions.none },
];

const TYPES: Option<EditingState["type"]>[] = [
	{ key: "individual", text: T.individualAward },
	{ key: "team", text: T.teamAward },
];

const MAX_TEAMS = 1000;

const FLAGS = [
	{ key: "rookie", text: T.flags.rookie.text, help: T.flags.rookie.help },
	{ key: "bench", text: T.flags.bench.text, help: T.flags.bench.help },
	{ key: "mip", text: T.flags.mip.text, help: T.flags.mip.help },
] as const;

const choose = <Key extends string | number>(
	options: Option<Key>[],
	raw: string,
) => options.find((option) => String(option.key) === raw)?.key;

type FormProps = {
	state: EditingState;
	disabled: boolean;
	set: <Key extends keyof EditingState>(
		key: Key,
		value: EditingState[Key],
	) => void;
};

type ChoiceProps<Key extends string | number> = {
	label: string;
	options: Option<Key>[];
	value: Key;
	disabled: boolean;
	onPick: (key: Key) => void;
};

const Choice = <Key extends string | number>({
	label,
	options,
	value,
	disabled,
	onPick,
}: ChoiceProps<Key>) => (
	<Select
		aria-label={label}
		value={value}
		disabled={disabled}
		onChange={(e) => {
			const key = choose(options, e.target.value);
			if (key !== undefined) {
				onPick(key);
			}
		}}
	>
		{options.map(({ key, text }) => (
			<option key={key} value={key}>
				{text}
			</option>
		))}
	</Select>
);

const NameRow = ({ state, disabled, set }: FormProps) => (
	<Cluster>
		<FormField label={T.name}>
			<TextField
				disabled={disabled}
				label={T.name}
				placeholder={T.name}
				value={state.name}
				onChange={(value) => set("name", value)}
			/>
		</FormField>
		<FormField label={T.abbrev}>
			<TextField
				disabled={disabled}
				label={T.abbrev}
				placeholder={T.abbrev}
				value={state.shortName}
				onChange={(value) => set("shortName", value)}
			/>
		</FormField>
	</Cluster>
);

const FormulaRow = ({ state, disabled, set }: FormProps) => (
	<FieldGroup label={T.formula}>
		<Cluster>
			<TextField
				disabled={disabled}
				label={T.formula}
				placeholder={T.formula}
				value={state.formula}
				onChange={(value) => set("formula", value)}
			/>
			{TEAM_AWARD_INFO.byPos ? (
				<Button
					busy={disabled}
					title={T.byPositionTitle}
					onClick={() => set("showByPos", !state.showByPos)}
				>
					{T.byPosition}
				</Button>
			) : null}
		</Cluster>
	</FieldGroup>
);

const withoutPosition = (formulas: EditingState["formulaByPos"], pos: string) =>
	Object.fromEntries(Object.entries(formulas).filter(([key]) => key !== pos));

const positionItems = ({ state, set }: FormProps): MenuItem[] =>
	POSITIONS.filter(
		(pos) =>
			!NOT_REAL_POSITIONS_AWARDS.has(pos) &&
			state.formulaByPos[pos] === undefined,
	).map((pos) => ({
		id: pos,
		label: pos,
		icon: "plus",
		onSelect: () => set("formulaByPos", { ...state.formulaByPos, [pos]: "" }),
	}));

const PositionRow = ({
	pos,
	formula,
	...form
}: FormProps & { pos: string; formula: string }) => (
	<Cluster>
		<span>{pos}</span>
		<TextField
			disabled={form.disabled}
			label={pos}
			placeholder={pos}
			value={formula}
			onChange={(value) =>
				form.set("formulaByPos", { ...form.state.formulaByPos, [pos]: value })
			}
		/>
		<Button
			variant="quiet"
			busy={form.disabled}
			title={fill(T.deletePositionFormula, { pos })}
			onClick={() =>
				form.set("formulaByPos", withoutPosition(form.state.formulaByPos, pos))
			}
		>
			<Icon name="close" label={fill(T.deletePositionFormula, { pos })} />
		</Button>
	</Cluster>
);

const PositionFormulas = (form: FormProps) => {
	if (!form.state.showByPos) {
		return null;
	}
	return (
		<Stack gap="sm">
			<Cluster>
				<Menu
					label={T.addPositionFormula}
					trigger={T.addPositionFormula}
					disabled={form.disabled}
					items={positionItems(form)}
				/>
				<HelpPopover title={T.positionFormulas.title}>
					{richText(T.positionFormulas.help)}
				</HelpPopover>
			</Cluster>
			{POSITIONS.map((pos) => {
				const formula = form.state.formulaByPos[pos];
				return formula === undefined ? null : (
					<PositionRow key={pos} pos={pos} formula={formula} {...form} />
				);
			})}
		</Stack>
	);
};

type RangeProps = FormProps & {
	numGamesPlayoffSeries: number[];
	playoffsByConf: number | false;
};

const statRangesOf = ({
	state,
	numGamesPlayoffSeries,
	playoffsByConf,
}: RangeProps): Option<EditingState["statRange"]>[] => {
	const rounds = numGamesPlayoffSeries.length;
	const ranges: Option<EditingState["statRange"]>[] = [
		{ key: "regularSeason", text: T.statRanges.regularSeason },
		{ key: "playoffs", text: T.statRanges.playoffs },
		{ key: "combined", text: T.statRanges.combined },
		...numGamesPlayoffSeries.map((_, i) => ({
			key: -(i + 1),
			text: helpers.upperCaseFirstLetter(
				helpers.playoffRoundName(rounds - i - 1, rounds, playoffsByConf),
			),
		})),
	];
	// Handle invalid statRange value, like if playoff size changed and a round is no longer valid
	return ranges.some((row) => row.key === state.statRange)
		? ranges
		: [...ranges, { key: state.statRange, text: T.statRanges.invalid }];
};

const GroupingField = ({ state, disabled, set }: FormProps) => {
	const playoffSeries = typeof state.statRange === "number";
	return (
		<FieldGroup label={T.grouping.label}>
			<Cluster>
				<Choice
					label={T.grouping.label}
					options={
						playoffSeries
							? [{ key: state.group, text: T.playoffSeries }]
							: GROUPS
					}
					value={state.group}
					disabled={disabled || playoffSeries}
					onPick={(group) => set("group", group)}
				/>
				{playoffSeries ? (
					<HelpPopover title={T.grouping.label}>
						{richText(T.grouping.help)}
					</HelpPopover>
				) : null}
			</Cluster>
		</FieldGroup>
	);
};

const FlagChecks = ({ state, disabled, set }: FormProps) => (
	<Stack gap="xs">
		{FLAGS.map(({ key, text, help }) => (
			<Cluster key={key}>
				<Checkbox
					label={text}
					checked={state[key]}
					disabled={disabled}
					onChange={(checked) => set(key, checked)}
				/>
				<HelpPopover title={text}>
					{key === "mip" ? richText(help) : help}
				</HelpPopover>
			</Cluster>
		))}
	</Stack>
);

const OptionsRow = (props: RangeProps) => (
	<Cluster gap="md">
		<GroupingField {...props} />
		<FormField label={T.range}>
			<Choice
				label={T.range}
				options={statRangesOf(props)}
				value={props.state.statRange}
				disabled={props.disabled}
				onPick={(range) => props.set("statRange", range)}
			/>
		</FormField>
		<FormField label={T.uiStats}>
			<Choice
				label={T.uiStats}
				options={SHOW_STATS}
				value={props.state.showStats}
				disabled={props.disabled}
				onPick={(stats) => props.set("showStats", stats)}
			/>
		</FormField>
		<FlagChecks {...props} />
	</Cluster>
);

const ActAsField = ({ state, disabled, set }: FormProps) => (
	<FieldGroup label={T.actAs.label}>
		<Cluster>
			<Choice
				label={T.actAs.label}
				options={ACT_AS}
				value={state.actAs}
				disabled={disabled}
				onPick={(actAs) => set("actAs", actAs)}
			/>
			<HelpPopover title={T.actAs.label}>
				{richText(T.actAs.help, opoyValues)}
			</HelpPopover>
		</Cluster>
	</FieldGroup>
);

const TeamsField = ({ state, disabled, set }: FormProps) => (
	<FormField label={T.numTeams}>
		<NumberField
			label={T.numTeams}
			value={state.numTeams}
			min={1}
			max={MAX_TEAMS}
			disabled={disabled}
			onChange={(value) => set("numTeams", value)}
		/>
	</FormField>
);

type Moves = {
	canMoveDown: boolean;
	canMoveUp: boolean;
	move: (direction: -1 | 1) => void;
	remove: () => void;
};

const OrderButtons = ({
	disabled,
	canMoveUp,
	canMoveDown,
	move,
	remove,
}: Moves & { disabled: boolean }) => (
	<Cluster>
		<Button
			busy={disabled}
			disabled={!canMoveUp}
			reason={copy.terms.unavailable.alreadyFirst}
			onClick={() => move(-1)}
		>
			<Icon name="arrowUp" label={T.moveUp} />
		</Button>
		<Button
			busy={disabled}
			disabled={!canMoveDown}
			reason={copy.terms.unavailable.alreadyLast}
			onClick={() => move(1)}
		>
			<Icon name="arrowDown" label={T.moveDown} />
		</Button>
		<Button busy={disabled} onClick={remove}>
			{copy.buttons.delete}
		</Button>
	</Cluster>
);

const TypeRow = ({ moves, ...form }: { moves: Moves } & FormProps) => (
	<Cluster gap="md">
		<FormField label={T.awardType}>
			<Choice
				label={T.awardType}
				options={TYPES}
				value={form.state.type}
				disabled={form.disabled}
				onPick={(type) => form.set("type", type)}
			/>
		</FormField>
		{form.state.type === "individual" ? (
			<ActAsField {...form} />
		) : (
			<TeamsField {...form} />
		)}
		<OrderButtons disabled={form.disabled} {...moves} />
	</Cluster>
);

const OpoyRow = ({ state, disabled, set }: FormProps) =>
	state.type === "individual" && state.actAs === "opoy" ? (
		<FieldGroup label={OPOY_FORMULA_NAME}>
			<Cluster>
				<TextField
					disabled={disabled}
					label={OPOY_FORMULA_NAME}
					placeholder={OPOY_FORMULA_NAME}
					value={state.opoyFormula}
					onChange={(value) => set("opoyFormula", value)}
				/>
				<HelpPopover title={T.opoy.title}>
					{richText(T.opoy.help, opoyValues)}
				</HelpPopover>
			</Cluster>
		</FieldGroup>
	) : null;

export const EditSettings = ({
	canMoveDown,
	canMoveUp,
	disabled,
	move,
	numGamesPlayoffSeries,
	playoffsByConf,
	remove,
	setState,
	state,
}: Moves & {
	disabled: boolean;
	numGamesPlayoffSeries: number[];
	playoffsByConf: number | false;
	setState: (state: EditingState) => void;
	state: EditingState;
}) => {
	const form: FormProps = {
		state,
		disabled,
		set: (key, value) => setState({ ...state, [key]: value }),
	};
	return (
		<Stack>
			<NameRow {...form} />
			<FormulaRow {...form} />
			<PositionFormulas {...form} />
			<OptionsRow
				{...form}
				numGamesPlayoffSeries={numGamesPlayoffSeries}
				playoffsByConf={playoffsByConf}
			/>
			<TypeRow moves={{ canMoveDown, canMoveUp, move, remove }} {...form} />
			<OpoyRow {...form} />
		</Stack>
	);
};
