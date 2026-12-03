import { Key, KeyItem, Panel } from "@fne/ui";
import { Slope, type SlopeItem } from "@fne/ui";
import { copy } from "../../../copy.ts";

const TEAMS = copy.designSlope.teams;
const POWER = copy.designSlope.power;
const YARDS_TEXT = copy.designSlope.yards;

const RANKS: SlopeItem[] = [
	{ id: "bos", label: TEAMS.bos, before: 3, after: 1 },
	{ id: "atl", label: TEAMS.atl, before: 7, after: 2, subject: true },
	{ id: "den", label: TEAMS.den, before: 2, after: 5 },
	{ id: "mia", label: TEAMS.mia, before: 5, after: 6 },
	{ id: "sea", label: TEAMS.sea, before: 1, after: 3 },
	{ id: "chi", label: TEAMS.chi, before: 8, after: 8 },
	{ id: "phi", label: TEAMS.phi, before: 4, after: 4 },
	{ id: "dal", label: TEAMS.dal, before: 6, after: 7 },
];

const SLOPE_HEIGHT = 320;
const rankText = (v: number) => `${v}`;

const PowerRank = () => (
	<Panel title={POWER.title} meta={POWER.meta} span={8}>
		<Slope
			items={RANKS}
			beforeTitle={POWER.before}
			afterTitle={POWER.after}
			format={rankText}
			height={SLOPE_HEIGHT}
			lowerIsBetter
			label={POWER.label}
		/>
		<Key>
			<KeyItem kind="line">{POWER.oneLine}</KeyItem>
			<KeyItem kind="line" color="var(--accent)">
				{TEAMS.atl}
			</KeyItem>
		</Key>
	</Panel>
);

const YARDS: SlopeItem[] = [
	{ id: "bos", label: TEAMS.bos, before: 5.4, after: 5.9 },
	{ id: "atl", label: TEAMS.atl, before: 5.1, after: 6.3, subject: true },
	{ id: "den", label: TEAMS.den, before: 5.8, after: 5.2 },
	{ id: "mia", label: TEAMS.mia, before: 5.2, after: 5.3 },
	{ id: "sea", label: TEAMS.sea, before: 6.0, after: 5.5 },
];

const yardsText = (v: number) => v.toFixed(1);

const YardsPerPlay = () => (
	<Panel title={copy.terms.yardsPerPlay.label} meta={YARDS_TEXT.meta} span={4}>
		<Slope
			items={YARDS}
			beforeTitle={YARDS_TEXT.before}
			afterTitle={YARDS_TEXT.after}
			format={yardsText}
			height={SLOPE_HEIGHT}
			label={YARDS_TEXT.label}
		/>
	</Panel>
);

export const SlopeDemo = () => (
	<>
		<PowerRank />
		<YardsPerPlay />
	</>
);
