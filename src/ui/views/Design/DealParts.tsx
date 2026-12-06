import {
	BarFigure,
	ChangeLine,
	DealBar,
	DealHalf,
	DealHalves,
	DealHead,
	DealSection,
	DivergingBar,
	IconButton,
	OpenName,
	PersonLine,
	Panel,
	SheetCard,
	SheetCardActions,
	SheetCardHead,
	Button,
	TeamMark,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";

const TEXT = copy.designComponents.dealParts;

const TEAMS = [
	{ abbrev: "CHI", region: "Chicago", name: "Bears" },
	{ abbrev: "GB", region: "Green Bay", name: "Packers" },
] as const;

const NOOP = () => undefined;

const Halves = () => (
	<DealHalves>
		{TEAMS.map((team) => (
			<DealHalf
				key={team.abbrev}
				head={
					<DealHead
						media={<TeamMark team={team} size="md" />}
						title={`${team.name} ${TEXT.receive}`}
						sub={TEXT.count}
					/>
				}
			>
				<Text tone="sub" as="p">
					{TEXT.list}
				</Text>
			</DealHalf>
		))}
	</DealHalves>
);

const Figures = () => (
	<DealSection title={TEXT.figures}>
		<BarFigure
			wide
			bar={<DivergingBar value={2} max={5} tone="better" />}
			value={TEXT.better}
		/>
		<BarFigure
			bar={<DivergingBar value={-3} max={5} tone="worse" />}
			value={TEXT.worse}
			tone="worse"
		/>
		<ChangeLine
			label={TEXT.position}
			bar={<DivergingBar value={1} max={5} tone="better" />}
			value={TEXT.step}
		/>
	</DealSection>
);

const Bar = () => (
	<DealBar
		verdict={
			<PersonLine media={<TeamMark team={TEAMS[1]} size="sm" />}>
				{TEXT.answer}
			</PersonLine>
		}
		actions={<Button variant="primary">{TEXT.propose}</Button>}
	/>
);

const Cell = () => (
	<SheetCard>
		<SheetCardHead
			face={<TeamMark team={TEAMS[0]} size="lg" />}
			title={TEXT.name}
			sub={TEXT.team}
			alert={TEXT.injury}
		/>
		<SheetCardActions>
			<OpenName onClick={NOOP}>{TEXT.open}</OpenName>
			<IconButton
				icon="close"
				variant="quiet"
				label={TEXT.remove}
				onClick={NOOP}
			/>
		</SheetCardActions>
	</SheetCard>
);

export const DealParts = () => (
	<Panel title={TEXT.title} meta={TEXT.meta} span={12}>
		<Halves />
		<Figures />
		<Bar />
		<Cell />
	</Panel>
);
