import { useEffect, useRef, useState } from "react";
import {
	Button,
	PlayCallScreen,
	PlayCardButton,
	PlayDiagram,
	Segmented,
} from "@fne/ui";
import type { SheetCall, SheetPoint } from "../../../common/liveCall.ts";
import { copy, fill } from "../../copy.ts";
import {
	formatDownAndDistance,
	scrimmageToFieldPos,
} from "../../util/playback/downAndDistance.ts";
import { cardsOn, tabsOf, firstTab, type Tab } from "./sheetCards.ts";

const PLAY_CLOCK_SECONDS = 25;
const URGENT_SECONDS = 5;
const SECOND_MS = 1000;
const HOTKEYS = 9;
const text = copy.liveGame.sheet;

type Send = (call: SheetCall) => void;

const usePlayClock = (running: boolean, onExpire: () => void) => {
	const [seconds, setSeconds] = useState(PLAY_CLOCK_SECONDS);
	const expire = useRef(onExpire);
	// A call that fails leaves the clock at zero, and it must not ask again by itself
	const expired = useRef(false);
	useEffect(() => {
		expire.current = onExpire;
	}, [onExpire]);
	useEffect(() => {
		if (!running) {
			return undefined;
		}
		if (seconds === 0) {
			if (!expired.current) {
				expired.current = true;
				expire.current();
			}
			return undefined;
		}
		const timer = window.setTimeout(() => setSeconds((s) => s - 1), SECOND_MS);
		return () => window.clearTimeout(timer);
	}, [running, seconds]);
	return seconds;
};

// The number keys call the cards in the order they are shown
const useHotkeys = (calls: SheetCall[], busy: boolean, onCall: Send) => {
	useEffect(() => {
		const press = (event: KeyboardEvent) => {
			const call = calls[Number(event.key) - 1];
			const typing = event.target instanceof HTMLInputElement;
			if (call && !busy && !typing && !event.metaKey && !event.ctrlKey) {
				event.preventDefault();
				onCall(call);
			}
		};
		window.addEventListener("keydown", press);
		return () => window.removeEventListener("keydown", press);
	}, [calls, busy, onCall]);
};

type Teams = readonly {
	abbrev: string;
	imgURL?: string;
	imgURLSmall?: string;
}[];

const titleOf = (point: SheetPoint, teams: Teams) => {
	if (point.try) {
		return point.side === "offense" ? text.try : text.tryDefense;
	}
	const own = teams[point.o]!.abbrev;
	const opp = teams[point.o === 0 ? 1 : 0]!.abbrev;
	const down = formatDownAndDistance(point.down, point.toGo, point.scrimmage);
	const pos = scrimmageToFieldPos(point.scrimmage, own, opp);
	return fill(copy.liveGame.play.situation, { down, pos });
};

// The team the coach is calling for, which on defense is the one without the ball
const logoOf = ({ o, side }: SheetPoint, teams: Teams) => {
	const team = teams[side === "offense" ? o : o === 0 ? 1 : 0];
	return team?.imgURLSmall ?? team?.imgURL;
};

const suggestionOf = ({ suggested }: SheetPoint) => {
	const plays: Record<string, string> = text.plays;
	return suggested
		? fill(text.suggests, { play: plays[suggested] ?? suggested })
		: text.coordinator;
};

type Props = {
	point: SheetPoint;
	teams: Teams;
	busy: boolean;
	paused: boolean;
	onCall: Send;
};

export const PlaySheet = ({ point, teams, busy, paused, onCall }: Props) => {
	const takeCoordinator = () => onCall({ kind: "coordinator" });
	const seconds = usePlayClock(!paused && !busy, takeCoordinator);
	const tabs = tabsOf(point);
	const [tab, setTab] = useState<Tab>(() => firstTab(point));
	const cards = cardsOn(point, tab);
	useHotkeys(
		cards.map((card) => card.call),
		busy,
		onCall,
	);
	return (
		<PlayCallScreen
			label={text.label}
			logo={logoOf(point, teams)}
			kicker={text[point.side]}
			title={titleOf(point, teams)}
			clock={seconds}
			clockLabel={text.clock}
			shown={tab}
			moreLabel={text.more}
			urgent={seconds <= URGENT_SECONDS}
			tabs={
				<Segmented
					label={text.groups}
					value={tab}
					onChange={setTab}
					items={tabs.map((id) => ({ id, label: text.tabs[id] }))}
				/>
			}
			footer={
				<Button busy={busy} onClick={takeCoordinator}>
					{suggestionOf(point)}
				</Button>
			}
		>
			{cards.map((card, i) => (
				<PlayCardButton
					key={card.key}
					hotkey={i < HOTKEYS ? i + 1 : undefined}
					name={card.name}
					note={card.note}
					art={
						card.art && (
							<PlayDiagram
								art={card.art}
								toGo={point.toGo}
								defense={point.side === "defense"}
							/>
						)
					}
					busy={busy}
					onClick={() => onCall(card.call)}
				/>
			))}
		</PlayCallScreen>
	);
};
