import type { ReactNode } from "react";
import type { CameraId } from "@fne/field3d";
import type { TeamNum } from "@fne/football";
import { FieldBar, Segmented, useViewState } from "@fne/ui";
import { copy } from "../../copy.ts";
import { Field3d } from "./Field3d.tsx";
import type { StageTeam } from "./stageDriver.ts";
import type { LiveSnap } from "./TrackLayer.tsx";

const text = copy.liveGame.view;
const VIEWS = ["solid", "flat"] as const;
const CAMERAS = ["broadcast", "coach", "all22"] as const;

// A game played on the field can be watched in 3D or from above. The 3D code and models load only when it is shown
export const FieldViews = ({
	live,
	offense,
	toGo,
	scrimmage,
	waiting,
	teams,
	flat,
}: {
	live: LiveSnap | undefined;
	offense: TeamNum | undefined;
	toGo: number | undefined;
	scrimmage: number | undefined;
	waiting: boolean;
	teams: readonly [StageTeam, StageTeam];
	flat: ReactNode;
}) => {
	const [view, setView] = useViewState<(typeof VIEWS)[number]>(
		"fieldView",
		"solid",
	);
	const [camera, setCamera] = useViewState<CameraId>(
		"fieldCamera",
		"broadcast",
	);
	return (
		<>
			<FieldBar>
				<Segmented
					label={text.label}
					value={view}
					onChange={setView}
					items={VIEWS.map((id) => ({ id, label: text[id] }))}
				/>
				{view === "solid" ? (
					<Segmented
						label={text.camera}
						value={camera}
						onChange={setCamera}
						items={CAMERAS.map((id) => ({ id, label: text[id] }))}
					/>
				) : null}
			</FieldBar>
			{view === "solid" ? (
				<Field3d
					live={live}
					offense={offense ?? 0}
					toGo={toGo}
					scrimmage={scrimmage}
					waiting={waiting}
					teams={teams}
					camera={camera}
				/>
			) : (
				flat
			)}
		</>
	);
};
