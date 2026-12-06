import { useState } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	Grid,
	GridColumn,
	Page,
	PageHeader,
	Panel,
} from "@fne/ui";
import type { AllStarPlayer } from "../../../common/types/allStar.ts";
import SelectMultiple from "../../components/SelectMultiple/index.tsx";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";

const SELECT_WIDTH = 300;

type MyAllStarPlayer = View<"allStarTeams">["allPossiblePlayers"][number];

type SectionState = {
	name: string;
	players: MyAllStarPlayer[];
	allowHealthy: boolean;
	allowInjured: boolean;
};

const Player = ({
	allPossiblePlayers,
	isClearable = false,
	onChange,
	p,
	selectedPIDs,
}: {
	allPossiblePlayers: MyAllStarPlayer[];
	isClearable?: boolean;
	onChange: (p: MyAllStarPlayer | null) => void;
	p: MyAllStarPlayer | null;
	selectedPIDs: (number | undefined)[];
}) => (
	<div style={{ width: SELECT_WIDTH }}>
		<SelectMultiple
			options={allPossiblePlayers.filter(
				(p2) => p2.pid === p?.pid || !selectedPIDs.includes(p2.pid),
			)}
			value={
				p === null ? null : allPossiblePlayers.find((p2) => p.pid === p2.pid)
			}
			getOptionLabel={(p) => `${p.name}, ${p.abbrev}`}
			getOptionValue={(p) => String(p.pid)}
			onChange={onChange}
			isClearable={isClearable}
		/>
	</div>
);

type SectionProps = SectionState & {
	selectedPIDs: (number | undefined)[];
	allPossibleHealthy: MyAllStarPlayer[];
	allPossibleInjured: MyAllStarPlayer[];
	sectionIndex: number;
	onChange: (
		sectionIndex: number,
		prevPlayer: MyAllStarPlayer,
	) => (p: MyAllStarPlayer | null) => void;
	onAdd: (sectionIndex: number) => (p: MyAllStarPlayer | null) => void;
};

const splitByHealth = ({
	players,
	allowHealthy,
	allowInjured,
}: SectionState) => {
	if (allowHealthy && allowInjured) {
		return {
			healthy: players.filter((p) => p.injury.gamesRemaining <= 0),
			injured: players.filter((p) => p.injury.gamesRemaining > 0),
		};
	}
	return {
		healthy: allowHealthy ? players : [],
		injured: allowInjured ? players : [],
	};
};

const HealthyPanel = (props: SectionProps & { healthy: MyAllStarPlayer[] }) => (
	<Panel title={props.name} span={12}>
		<Cluster gap="md">
			{props.healthy.map((p, i) => (
				<Player
					key={i}
					allPossiblePlayers={props.allPossibleHealthy}
					onChange={props.onChange(props.sectionIndex, p)}
					p={p}
					selectedPIDs={props.selectedPIDs}
				/>
			))}
		</Cluster>
	</Panel>
);

const InjuredPanel = (props: SectionProps & { injured: MyAllStarPlayer[] }) => (
	<Panel
		title={
			props.allowHealthy
				? `${props.name} ${copy.allStarTeams.injuredSuffix}`
				: props.name
		}
		span={12}
	>
		<Cluster gap="md">
			{props.injured.map((p, i) => (
				<Player
					key={i}
					allPossiblePlayers={props.allPossibleInjured}
					onChange={props.onChange(props.sectionIndex, p)}
					p={p}
					selectedPIDs={props.selectedPIDs}
					isClearable
				/>
			))}
			<Player
				allPossiblePlayers={props.allPossibleInjured}
				onChange={props.onAdd(props.sectionIndex)}
				p={null}
				selectedPIDs={props.selectedPIDs}
				isClearable
			/>
		</Cluster>
	</Panel>
);

const Section = (props: SectionProps) => {
	const { healthy, injured } = splitByHealth(props);
	return (
		<>
			{props.allowHealthy ? (
				<HealthyPanel {...props} healthy={healthy} />
			) : null}
			{props.allowInjured ? (
				<InjuredPanel {...props} injured={injured} />
			) : null}
		</>
	);
};

const replacePlayers = (
	sections: SectionState[],
	sectionIndex: number,
	players: MyAllStarPlayer[],
) =>
	sections.map((section, i) =>
		i === sectionIndex ? { ...section, players } : section,
	);

const minimalPlayer = (p: MyAllStarPlayer): AllStarPlayer => ({
	pid: p.pid,
	tid: p.tid,
	name: p.name,
	...(p.injury.gamesRemaining > 0 ? { injured: true } : {}),
});

const save = async (sections: SectionState[]) => {
	const [first, second, remaining] = sections.map((section) =>
		section.players.map(minimalPlayer),
	);
	await toWorker("main", "allStarDraftSetPlayers", {
		teams: [first ?? [], second ?? []],
		remaining: remaining ?? [],
	});
};

const useEditing = (initialSections: SectionState[]) => {
	const [sections, setSections] = useState(initialSections);
	const onChange =
		(sectionIndex: number, prevPlayer: MyAllStarPlayer) =>
		(p: MyAllStarPlayer | null) => {
			const players = sections[sectionIndex]?.players ?? [];
			if (!players.includes(prevPlayer)) {
				return;
			}
			setSections(
				replacePlayers(
					sections,
					sectionIndex,
					p
						? players.map((other) => (other === prevPlayer ? p : other))
						: players.filter((other) => other !== prevPlayer),
				),
			);
		};
	const onAdd = (sectionIndex: number) => (p: MyAllStarPlayer | null) => {
		if (p) {
			const players = sections[sectionIndex]?.players ?? [];
			setSections(replacePlayers(sections, sectionIndex, [...players, p]));
		}
	};
	return { sections, onChange, onAdd };
};

const EditAllStars = ({
	allPossiblePlayers,
	initialSections,
	onDone,
}: {
	allPossiblePlayers: MyAllStarPlayer[];
	initialSections: SectionState[];
	onDone: () => void;
}) => {
	const { sections, onChange, onAdd } = useEditing(initialSections);
	const selectedPIDs = sections.flatMap((section) =>
		section.players.map((p) => p.pid),
	);
	const allPossibleInjured = allPossiblePlayers.filter(
		(p) => p.injury.gamesRemaining > 0,
	);
	const allPossibleHealthy = allPossiblePlayers.filter(
		(p) => p.injury.gamesRemaining <= 0,
	);
	return (
		<Page>
			<PageHeader title={copy.allStarTeams.edit} />
			<form
				onSubmit={async (event) => {
					event.preventDefault();
					await save(sections);
					onDone();
				}}
			>
				<Grid>
					{sections.map((section, i) => (
						<Section
							key={i}
							{...section}
							selectedPIDs={selectedPIDs}
							allPossibleHealthy={allPossibleHealthy}
							allPossibleInjured={allPossibleInjured}
							sectionIndex={i}
							onChange={onChange}
							onAdd={onAdd}
						/>
					))}
					<GridColumn span={12}>
						<Cluster>
							<Button type="submit" variant="primary">
								{copy.allStarTeams.update}
							</Button>
							<Button onClick={onDone}>{copy.buttons.cancel}</Button>
						</Cluster>
					</GridColumn>
				</Grid>
			</form>
		</Page>
	);
};

export default EditAllStars;
