import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { newFaceSeed } from "../../../common/userGm.ts";
import type { State } from "./types.ts";
import { Button, Cluster } from "@fne/ui";
import { copy } from "../../copy.ts";
import type { PersonSex } from "../../util/flatFace/engine.ts";

type Props = {
	seed: number;
	sex: PersonSex;
	disabled: boolean;
	reason: string;
	onChange: (seed: number) => void;
};

// The user's portrait with a button that draws another, the way the other GMs' faces are drawn
export const GmPortraitEditor = ({
	disabled,
	reason,
	onChange,
	...face
}: Props) => (
	<Cluster gap="md">
		<Avatar kind="user" {...face} frame="lg" />
		<Button
			disabled={disabled}
			reason={reason}
			onClick={() => onChange(newFaceSeed())}
		>
			{copy.userGm.newFace}
		</Button>
	</Cluster>
);

type SettingProps = {
	state: Pick<State, "gmFaceSeed" | "gmGender">;
	disabled: boolean;
	reason: string;
	onChange: (key: "gmFaceSeed", value: string) => void;
};

export const GmPortraitSetting = ({
	state,
	disabled,
	reason,
	onChange,
}: SettingProps) => (
	<GmPortraitEditor
		seed={Number(state.gmFaceSeed)}
		sex={state.gmGender === "female" ? "female" : "male"}
		disabled={disabled}
		reason={reason}
		onChange={(seed) => onChange("gmFaceSeed", String(seed))}
	/>
);
