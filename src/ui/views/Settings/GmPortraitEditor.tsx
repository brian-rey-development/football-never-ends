import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { newFaceSeed } from "../../../common/userGm.ts";
import type { State } from "./SettingsForm.tsx";
import { Button } from "@fne/ui";
import { copy } from "../../copy.ts";
import type { PersonSex } from "../../util/flatFace/engine.js";

type Props = {
	seed: number;
	sex: PersonSex;
	disabled: boolean;
	onChange: (seed: number) => void;
};

// The user's portrait with a button that draws another, the way the other GMs' faces are drawn
export const GmPortraitEditor = ({ disabled, onChange, ...face }: Props) => (
	<span className="ds-gm-portrait">
		<Avatar kind="user" {...face} frame="lg" />
		<Button disabled={disabled} onClick={() => onChange(newFaceSeed())}>
			{copy.userGm.newFace}
		</Button>
	</span>
);

type SettingProps = {
	state: Pick<State, "gmFaceSeed" | "gmGender">;
	disabled: boolean;
	onChange: (key: "gmFaceSeed", value: string) => void;
};

export const GmPortraitSetting = ({
	state,
	disabled,
	onChange,
}: SettingProps) => (
	<GmPortraitEditor
		seed={Number(state.gmFaceSeed)}
		sex={state.gmGender === "female" ? "female" : "male"}
		disabled={disabled}
		onChange={(seed) => onChange("gmFaceSeed", String(seed))}
	/>
);
