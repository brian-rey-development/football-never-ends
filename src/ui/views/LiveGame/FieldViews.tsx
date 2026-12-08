import type { ReactNode } from "react";
import type { CameraId } from "@fne/field3d";
import { FieldBar, Segmented, useViewState } from "@fne/ui";
import { copy } from "../../copy.ts";
import { Field3d } from "./Field3d.tsx";
import type { StageInput } from "./stageDriver.ts";

const text = copy.liveGame.view;
const VIEWS = ["solid", "flat"] as const;
const CAMERAS = ["broadcast", "coach", "all22"] as const;

export const useFieldView = () => {
	const [view, setView] = useViewState<(typeof VIEWS)[number]>(
		"fieldView",
		"solid",
	);
	const [camera, setCamera] = useViewState<CameraId>(
		"fieldCamera",
		"broadcast",
	);
	return { view, setView, camera, setCamera };
};

type View = ReturnType<typeof useFieldView>;

export const FieldSwitches = ({ view, setView, camera, setCamera }: View) => (
	<>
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
	</>
);

// The 3D code and models load only when the 3D view is the one shown
export const FieldPicture = ({
	chosen: { view, camera },
	stage,
	flat,
}: {
	chosen: View;
	stage: StageInput;
	flat: ReactNode;
}) => (view === "solid" ? <Field3d {...stage} camera={camera} /> : flat);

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
