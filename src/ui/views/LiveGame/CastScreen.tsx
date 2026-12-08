import { useEffect, type ReactNode } from "react";
import { BroadcastStage, Button, Panel, ScoreBug, useViewState } from "@fne/ui";
import { copy } from "../../copy.ts";
import { castBug } from "./castBug.ts";
import { FieldPicture, FieldSwitches, useFieldView } from "./FieldViews.tsx";
import type { StageInput } from "./stageDriver.ts";

const text = copy.liveGame.cast;

const useEscape = (onEscape: () => void) => {
	useEffect(() => {
		const press = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				onEscape();
			}
		};
		window.addEventListener("keydown", press);
		return () => window.removeEventListener("keydown", press);
	}, [onEscape]);
};

export type CastProps = {
	stage: StageInput;
	flat: ReactNode;
	bug: Parameters<typeof castBug>;
	period: string;
	clock: string | undefined;
	leaders: ReactNode;
	plays: ReactNode;
	call: ReactNode;
	bar: ReactNode;
	onClose: () => void;
};

// The game on the whole screen, as a broadcast with the coach's panels around it
export const CastScreen = (props: CastProps) => {
	const chosen = useFieldView();
	const [panels, setPanels] = useViewState("castPanels", true);
	useEscape(props.onClose);
	return (
		<BroadcastStage
			field={
				<FieldPicture chosen={chosen} stage={props.stage} flat={props.flat} />
			}
			bug={
				<ScoreBug
					label={copy.liveGame.scoreboard.label}
					period={props.period}
					clock={props.clock}
					{...castBug(...props.bug)}
				/>
			}
			tools={
				<>
					<FieldSwitches {...chosen} />
					<Button aria-pressed={panels} onClick={() => setPanels(!panels)}>
						{text.panels}
					</Button>
					<Button onClick={props.onClose}>{text.close}</Button>
				</>
			}
			left={
				panels ? (
					<Panel title={copy.liveGame.matchCenter.panels.gameLeaders}>
						{props.leaders}
					</Panel>
				) : null
			}
			right={
				panels ? (
					<Panel title={copy.liveGame.matchCenter.panels.playByPlay}>
						{props.plays}
					</Panel>
				) : null
			}
			call={props.call}
			bar={props.bar}
		/>
	);
};
