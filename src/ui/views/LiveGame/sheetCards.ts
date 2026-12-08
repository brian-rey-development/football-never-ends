import type {
	CardGroup,
	PlayCard,
	SheetCall,
	SheetPoint,
} from "../../../common/liveCall.ts";
import { copy, fill } from "../../copy.ts";

export type Tab = CardGroup | "special";

const ORDER: readonly CardGroup[] = [
	"run",
	"quick",
	"mid",
	"deep",
	"zone",
	"man",
	"blitz",
];
const KICKS = [
	"fieldGoal",
	"punt",
	"extraPoint",
	"twoPointConversion",
] as const;
const SHORT_TO_GO = 3;
const MEDIUM_TO_GO = 8;
const text = copy.liveGame.sheet;

const kicksOf = ({ options }: SheetPoint) =>
	KICKS.filter((kick) => options.includes(kick));

const callable = ({ side, options, cards }: SheetPoint) =>
	side === "defense"
		? cards
		: cards.filter((card) => options.includes(card.playType!));

export const tabsOf = (point: SheetPoint): Tab[] => {
	const groups = new Set(callable(point).map((card) => card.group));
	return [
		...ORDER.filter((group) => groups.has(group)),
		...(kicksOf(point).length > 0 ? ["special" as const] : []),
	];
};

const depthFor = (toGo: number): Tab => {
	if (toGo <= SHORT_TO_GO) {
		return "quick";
	}
	return toGo <= MEDIUM_TO_GO ? "mid" : "deep";
};

const wantedTab = ({ suggested, toGo }: SheetPoint) => {
	if (KICKS.some((kick) => kick === suggested)) {
		return "special";
	}
	return suggested === "pass" ? depthFor(toGo) : suggested;
};

// The tab the coordinator is thinking about, so the likely play is one key away
export const firstTab = (point: SheetPoint): Tab => {
	const tabs = tabsOf(point);
	const wanted = wantedTab(point);
	return tabs.find((tab) => tab === wanted) ?? tabs[0]!;
};

type SheetCard = {
	key: string;
	name: string;
	note: string;
	art?: PlayCard["art"];
	call: SheetCall;
};

const noteOf = ({ rushers, formation, playAction }: PlayCard) => {
	if (rushers !== undefined) {
		return fill(text.rushers, { n: rushers });
	}
	const name = formation ?? "";
	return playAction ? fill(text.playAction, { formation: name }) : name;
};

const sheetCard = (card: PlayCard): SheetCard => ({
	key: card.id,
	name: card.name,
	note: noteOf(card),
	art: card.art,
	call: card.playType
		? { kind: "play", playType: card.playType, play: card.id }
		: { kind: "defense", coverage: card.id },
});

export const cardsOn = (point: SheetPoint, tab: Tab): SheetCard[] =>
	tab === "special"
		? kicksOf(point).map((playType) => ({
				key: playType,
				name: text.plays[playType],
				note: text.kickNote,
				call: { kind: "play", playType },
			}))
		: callable(point)
				.filter((card) => card.group === tab)
				.map(sheetCard);
