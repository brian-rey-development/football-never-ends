import { useEffect } from "react";
import { MAX_GM_NAME_LENGTH, newFaceSeed } from "../../../common/userGm.ts";
import type { NewLeagueSettings } from "../../../common/settingsTypes.ts";
import { toWorker } from "../../util/toWorker.ts";
import { copy } from "../../copy.ts";
import {
	Button,
	Cluster,
	FieldGroup,
	FormField,
	Grow,
	InputGroup,
	Select,
	Stack,
	TextField,
} from "@fne/ui";
import { GmPortraitEditor } from "../Settings/GmPortraitEditor.tsx";

type Gender = NewLeagueSettings["gmGender"];

// A name the user typed is never replaced by a draw
export type GmDraft = Pick<
	NewLeagueSettings,
	"gmFirstName" | "gmLastName" | "gmFaceSeed" | "gmGender"
> & { typed: boolean };

export const EMPTY_GM: GmDraft = {
	gmFirstName: "",
	gmLastName: "",
	gmFaceSeed: 0,
	gmGender: "male",
	typed: false,
};

const GENDERS: Gender[] = ["male", "female"];

type Props = {
	gm: GmDraft;
	disabled: boolean;
	onChange: (patch: Partial<GmDraft>) => void;
};

const drawName = async (gender: Gender, onChange: Props["onChange"]) => {
	const name = await toWorker("main", "randomGmName", gender);
	onChange({ gmFirstName: name.firstName, gmLastName: name.lastName });
};

// The form opens with a drawn name and face, so a player who does not care can start without typing anything
const useDrawnDefaults = ({ gm, onChange }: Props) => {
	const blank = gm.gmFirstName === "" && gm.gmLastName === "" && !gm.typed;
	const noFace = gm.gmFaceSeed === 0;
	useEffect(() => {
		if (blank) {
			void drawName(gm.gmGender, onChange);
		}
		if (noFace) {
			onChange({ gmFaceSeed: newFaceSeed() });
		}
	}, [blank, noFace, gm.gmGender, onChange]);
};

const FIELD_LABEL = {
	gmFirstName: copy.userGm.firstName,
	gmLastName: copy.userGm.lastName,
} as const;

const NameInput = ({
	field,
	props,
}: {
	field: keyof typeof FIELD_LABEL;
	props: Props;
}) => (
	<TextField
		label={FIELD_LABEL[field]}
		placeholder={FIELD_LABEL[field]}
		maxLength={MAX_GM_NAME_LENGTH}
		disabled={props.disabled}
		value={props.gm[field]}
		onChange={(value) => props.onChange({ [field]: value, typed: true })}
	/>
);

const NameRow = (props: Props) => (
	<InputGroup>
		<NameInput field="gmFirstName" props={props} />
		<NameInput field="gmLastName" props={props} />
		<Button
			busy={props.disabled}
			onClick={() => {
				props.onChange({ typed: false });
				void drawName(props.gm.gmGender, props.onChange);
			}}
		>
			{copy.userGm.randomName}
		</Button>
	</InputGroup>
);

const changeGender = ({ gm, onChange }: Props, gmGender: Gender) => {
	onChange({ gmGender });
	if (!gm.typed) {
		void drawName(gmGender, onChange);
	}
};

const GenderSelect = (props: Props) => (
	<FormField label={copy.userGm.gender} htmlFor="new-league-gender">
		<Select
			id="new-league-gender"
			disabled={props.disabled}
			value={props.gm.gmGender}
			onChange={(event) =>
				changeGender(props, event.target.value === "female" ? "female" : "male")
			}
		>
			{GENDERS.map((gender) => (
				<option key={gender} value={gender}>
					{copy.userGm.genders[gender]}
				</option>
			))}
		</Select>
	</FormField>
);

const Identity = (props: Props) => (
	<Cluster gap="lg">
		<GmPortraitEditor
			seed={props.gm.gmFaceSeed}
			sex={props.gm.gmGender}
			disabled={props.disabled}
			reason={copy.newLeague.unavailable.loadingFile}
			onChange={(gmFaceSeed) => props.onChange({ gmFaceSeed })}
		/>
		<Grow>
			<Stack gap="md">
				<NameRow {...props} />
				<GenderSelect {...props} />
			</Stack>
		</Grow>
	</Cluster>
);

// Who the user is in the league, named and drawn like the league's other GMs
export const GmFields = (props: Props) => {
	useDrawnDefaults(props);
	return (
		<FieldGroup label={copy.userGm.title} hint={copy.userGm.tip}>
			<Identity {...props} />
		</FieldGroup>
	);
};
