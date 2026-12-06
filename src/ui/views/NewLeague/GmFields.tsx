import { useEffect } from "react";
import { MAX_GM_NAME_LENGTH, newFaceSeed } from "../../../common/userGm.ts";
import type { NewLeagueSettings } from "../../../common/settingsTypes.ts";
import { toWorker } from "../../util/toWorker.ts";
import { copy } from "../../copy.ts";
import {
	Cluster,
	FieldRow,
	Grow,
	IconButton,
	Segmented,
	Stack,
	Text,
	TextField,
} from "@fne/ui";
import { Avatar } from "../../components/domain/avatar/Avatar.tsx";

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

const Names = (props: Props) => (
	<FieldRow>
		<Stack gap="sm">
			<NameInput field="gmFirstName" props={props} />
			<NameInput field="gmLastName" props={props} />
		</Stack>
		<IconButton
			icon="cycle"
			variant="quiet"
			label={copy.userGm.randomName}
			disabled={props.disabled}
			onClick={() => {
				props.onChange({ typed: false });
				void drawName(props.gm.gmGender, props.onChange);
			}}
		/>
	</FieldRow>
);

const changeGender = ({ gm, onChange }: Props, gmGender: Gender) => {
	onChange({ gmGender });
	if (!gm.typed) {
		void drawName(gmGender, onChange);
	}
};

const GenderChoice = (props: Props) => (
	<Segmented
		label={copy.userGm.gender}
		items={GENDERS.map((id) => ({ id, label: copy.userGm.genders[id] }))}
		value={props.gm.gmGender}
		onChange={(gender) => changeGender(props, gender)}
	/>
);

const Face = (props: Props) => (
	<Cluster gap="xs" nowrap>
		<Avatar
			kind="user"
			seed={props.gm.gmFaceSeed}
			sex={props.gm.gmGender}
			frame="lg"
		/>
		<IconButton
			icon="cycle"
			variant="quiet"
			label={copy.userGm.newFace}
			disabled={props.disabled}
			onClick={() => props.onChange({ gmFaceSeed: newFaceSeed() })}
		/>
	</Cluster>
);

// Who the user is in the league, named and drawn like the league's other GMs. Each redraw sits beside what it changes
export const GmFields = (props: Props) => {
	useDrawnDefaults(props);
	return (
		<Cluster gap="lg" nowrap>
			<Face {...props} />
			<Grow>
				<Stack gap="sm">
					<Names {...props} />
					<Text tone="sub" as="p">
						{copy.userGm.tip}
					</Text>
					<Cluster>
						<GenderChoice {...props} />
					</Cluster>
				</Stack>
			</Grow>
		</Cluster>
	);
};
