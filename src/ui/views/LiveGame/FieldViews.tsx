import { useEffect, type ReactNode } from "react";
import type { CameraId } from "@fne/field3d";
import { Button, FieldBar, Segmented, useViewState } from "@fne/ui";
import { copy } from "../../copy.ts";
import { Field3d } from "./Field3d.tsx";
import type { StageInput } from "./stageDriver.ts";

const text = copy.liveGame.view;
const VIEWS = ["solid", "flat"] as const;
const CAMERAS = ["broadcast", "close", "coach", "skycam", "all22"] as const;
const CAMERA_KEY = "c";
const NAMES_KEY = "v";

export const useFieldView = () => {
	const [view, setView] = useViewState<(typeof VIEWS)[number]>(
		"fieldView",
		"solid",
	);
	const [camera, setCamera] = useViewState<CameraId>(
		"fieldCamera",
		"broadcast",
	);
	const [names, setNames] = useViewState("fieldNames", true);
	return { view, setView, camera, setCamera, names, setNames };
};

type View = ReturnType<typeof useFieldView>;

// C goes round the cameras and V shows or hides the names
const useViewKeys = ({ camera, setCamera, names, setNames }: View) => {
	useEffect(() => {
		const press = (event: KeyboardEvent) => {
			const typing = event.target instanceof HTMLInputElement;
			if (typing || event.metaKey || event.ctrlKey || event.altKey) {
				return;
			}
			const key = event.key.toLowerCase();
			if (key === CAMERA_KEY) {
				const next = (CAMERAS.indexOf(camera) + 1) % CAMERAS.length;
				setCamera(CAMERAS[next]!);
			} else if (key === NAMES_KEY) {
				setNames(!names);
			}
		};
		window.addEventListener("keydown", press);
		return () => window.removeEventListener("keydown", press);
	}, [camera, setCamera, names, setNames]);
};

const SolidSwitches = ({ camera, setCamera, names, setNames }: View) => (
	<>
		<Segmented
			label={text.camera}
			value={camera}
			onChange={setCamera}
			items={CAMERAS.map((id) => ({ id, label: text[id] }))}
		/>
		<Button
			aria-pressed={names}
			title={text.hint}
			onClick={() => setNames(!names)}
		>
			{text.names}
		</Button>
	</>
);

export const FieldSwitches = (chosen: View) => {
	useViewKeys(chosen);
	return (
		<>
			<Segmented
				label={text.label}
				value={chosen.view}
				onChange={chosen.setView}
				items={VIEWS.map((id) => ({ id, label: text[id] }))}
			/>
			{chosen.view === "solid" ? <SolidSwitches {...chosen} /> : null}
		</>
	);
};

// The 3D code and models load only when the 3D view is the one shown
export const FieldPicture = ({
	chosen: { view, camera, names },
	stage,
	flat,
}: {
	chosen: View;
	stage: StageInput;
	flat: ReactNode;
}) =>
	view === "solid" ? (
		<Field3d {...stage} names={names} camera={camera} />
	) : (
		flat
	);

// A game played on the field can be watched in 3D or from above
export const FieldViews = ({
	stage,
	flat,
	action,
}: {
	stage: StageInput;
	flat: ReactNode;
	action: ReactNode;
}) => {
	const chosen = useFieldView();
	return (
		<>
			<FieldBar>
				<FieldSwitches {...chosen} />
				{action}
			</FieldBar>
			<FieldPicture chosen={chosen} stage={stage} flat={flat} />
		</>
	);
};
