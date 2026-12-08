import { useEffect, type ReactNode } from "react";
import {
	BroadcastStage,
	Button,
	Panel,
	ScoreBug,
	Segmented,
	useViewState,
} from "@fne/ui";
import { BrandBadge } from "../../components/Brand.tsx";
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
	lower: ReactNode;
	call: ReactNode;
	bar: ReactNode;
	onClose: () => void;
};

const SIDES = ["plays", "leaders"] as const;

const SidePanel = ({
	plays,
	leaders,
}: Pick<CastProps, "plays" | "leaders">) => {
	const [side, setSide] = useViewState<(typeof SIDES)[number]>(
		"castSide",
		"plays",
	);
	const titles = copy.liveGame.matchCenter.panels;
	return (
		<Panel
			title={side === "plays" ? titles.playByPlay : titles.gameLeaders}
			actions={
				<Segmented
					label={text.sides}
					value={side}
					onChange={setSide}
					items={SIDES.map((id) => ({ id, label: text[id] }))}
				/>
			}
		>
			{side === "plays" ? plays : leaders}
		</Panel>
	);
};

const Bug = ({ bug, period, clock }: CastProps) => (
	<ScoreBug
		label={copy.liveGame.scoreboard.label}
		period={period}
		clock={clock}
		{...castBug(...bug)}
	/>
);

// The game on the whole screen, as a broadcast with the coach's panels around it
export const CastScreen = (props: CastProps) => {
	const chosen = useFieldView();
	const [panels, setPanels] = useViewState("castPanels", true);
	useEscape(props.onClose);
	const stage = { ...props.stage, zoom: true };
	return (
		<BroadcastStage
			brand={<BrandBadge />}
			bug={<Bug {...props} />}
			tools={
				<>
					<FieldSwitches {...chosen} />
					<Button aria-pressed={panels} onClick={() => setPanels(!panels)}>
						{text.panels}
					</Button>
					<Button onClick={props.onClose}>{text.close}</Button>
				</>
			}
			field={<FieldPicture chosen={chosen} stage={stage} flat={props.flat} />}
			side={
				panels ? (
					<SidePanel plays={props.plays} leaders={props.leaders} />
				) : null
			}
			lower={props.call ? null : props.lower}
			call={props.call}
			bar={props.bar}
		/>
	);
};
