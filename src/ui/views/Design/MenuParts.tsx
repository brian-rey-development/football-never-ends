import { Cluster, Menu, type MenuItem, Panel, SplitButton } from "@fne/ui";
import { copy } from "../../copy.ts";

const TEXT = copy.designComponents.menuParts;

const NOOP = () => undefined;

const PLAY_ITEMS: MenuItem[] = [
	{
		id: "week",
		label: TEXT.week,
		icon: "fastForward",
		shortcut: TEXT.weekKeys,
		onSelect: NOOP,
	},
	{
		id: "playoffs",
		label: TEXT.playoffs,
		icon: "fastForward",
		shortcut: TEXT.playoffsKeys,
		onSelect: NOOP,
	},
];

const SWITCH_ITEMS: MenuItem[] = [
	{ id: "team", label: TEXT.switchTeam, icon: "cycle", onSelect: NOOP },
	{ id: "league", label: TEXT.switchLeague, icon: "league", onSelect: NOOP },
];

export const MenuParts = () => (
	<Panel title={TEXT.title} meta={TEXT.meta} span={6}>
		<Cluster>
			<SplitButton onClick={NOOP} menuLabel={TEXT.more} items={PLAY_ITEMS}>
				{TEXT.play}
			</SplitButton>
			<SplitButton
				tone="alert"
				onClick={NOOP}
				menuLabel={TEXT.more}
				items={PLAY_ITEMS}
			>
				{TEXT.stop}
			</SplitButton>
			<Menu label={TEXT.switcher} face={TEXT.team} items={SWITCH_ITEMS} />
		</Cluster>
	</Panel>
);
