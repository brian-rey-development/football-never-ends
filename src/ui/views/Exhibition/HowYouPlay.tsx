import {
	FormField,
	ModeCards,
	Segmented,
	Select,
	SetupPanel,
	Text,
} from "@fne/ui";
import type { OffenseScheme } from "../../../common/executiveTypes.ts";
import { copy, fill } from "../../copy.ts";
import { modeOf, withMode } from "./matchup.ts";
import type { ExhibitionState } from "./useExhibitionState.ts";

const BOOKS = Object.keys(copy.staffTerms.offenseShort) as OffenseScheme[];
// The left banner is the second slot, so every pair of choices reads in the order the teams stand
const SLOTS = [1, 0] as const;
const MODES = ["sim", "watch", "coach"] as const;
const SIDES = ["offense", "defense", "both"] as const;
const text = copy.exhibition.engine;

const teamLabel = (teams: ExhibitionState["teams"], slot: 0 | 1) =>
	teams[slot]?.t.region ?? copy.exhibition.loading;

const PlaybookSelect = ({
	slot,
	engine,
	setEngine,
	teams,
	simmingGame,
}: ExhibitionState & { slot: 0 | 1 }) => (
	<FormField label={fill(text.playbook, { team: teamLabel(teams, slot) })}>
		<Select
			value={engine.playbooks[slot]}
			disabled={simmingGame}
			onChange={(event) => {
				const playbooks: typeof engine.playbooks = [...engine.playbooks];
				playbooks[slot] = event.target.value as OffenseScheme;
				setEngine({ ...engine, playbooks });
			}}
		>
			{BOOKS.map((book) => (
				<option key={book} value={book}>
					{copy.staffTerms.offenseShort[book]}
				</option>
			))}
		</Select>
	</FormField>
);

const CallOptions = ({ engine, setEngine, teams }: ExhibitionState) => {
	const calls = engine.calls;
	if (!calls || calls.side === "watch") {
		return null;
	}
	return (
		<>
			<Segmented
				label={text.team}
				value={String(calls.team)}
				onChange={(id) =>
					setEngine({
						...engine,
						calls: { ...calls, team: id === "0" ? 0 : 1 },
					})
				}
				items={SLOTS.map((slot) => ({
					id: String(slot),
					label: fill(text.coachFor, { team: teamLabel(teams, slot) }),
				}))}
			/>
			<Segmented
				label={text.calls}
				value={calls.side}
				onChange={(side) => setEngine({ ...engine, calls: { ...calls, side } })}
				items={SIDES.map((id) => ({ id, label: text.sides[id] }))}
			/>
		</>
	);
};

export const HowYouPlay = (state: ExhibitionState) => {
	const { engine, setEngine } = state;
	const mode = modeOf(engine);
	return (
		<>
			<ModeCards
				label={text.label}
				value={mode}
				onChange={(next) => setEngine(withMode(engine, next))}
				items={MODES.map((id) => ({ id, ...text.modes[id] }))}
			/>
			{mode === "sim" ? null : (
				<SetupPanel>
					<CallOptions {...state} />
					{SLOTS.map((slot) => (
						<PlaybookSelect key={slot} slot={slot} {...state} />
					))}
					<Text tone="sub">{text.fieldNote}</Text>
				</SetupPanel>
			)}
		</>
	);
};
