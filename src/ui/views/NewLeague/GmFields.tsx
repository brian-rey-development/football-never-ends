import { useEffect } from "react";
import { MAX_GM_NAME_LENGTH, newFaceSeed } from "../../../common/userGm.ts";
import type { NewLeagueSettings } from "../../../common/settingsTypes.ts";
import { toWorker } from "../../util/toWorker.ts";
import { copy } from "../../copy.ts";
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
	<input
		className="form-control"
		aria-label={FIELD_LABEL[field]}
		placeholder={FIELD_LABEL[field]}
		maxLength={MAX_GM_NAME_LENGTH}
		disabled={props.disabled}
		value={props.gm[field]}
		onChange={(event) =>
			props.onChange({ [field]: event.target.value, typed: true })
		}
	/>
);

const NameRow = (props: Props) => (
	<div className="input-group">
		<NameInput field="gmFirstName" props={props} />
		<NameInput field="gmLastName" props={props} />
		<button
			className="btn btn-light-bordered"
			type="button"
			disabled={props.disabled}
			onClick={() => {
				props.onChange({ typed: false });
				void drawName(props.gm.gmGender, props.onChange);
			}}
		>
			{copy.userGm.randomName}
		</button>
	</div>
);

const changeGender = ({ gm, onChange }: Props, gmGender: Gender) => {
	onChange({ gmGender });
	if (!gm.typed) {
		void drawName(gmGender, onChange);
	}
};

const GenderSelect = (props: Props) => (
	<label className="ds-gm-field">
		{copy.userGm.gender}
		<select
			className="form-select"
			aria-label={copy.userGm.gender}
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
		</select>
	</label>
);

const Identity = (props: Props) => (
	<div className="ds-gm-fields">
		<GmPortraitEditor
			seed={props.gm.gmFaceSeed}
			sex={props.gm.gmGender}
			disabled={props.disabled}
			onChange={(gmFaceSeed) => props.onChange({ gmFaceSeed })}
		/>
		<div className="ds-gm-identity">
			<NameRow {...props} />
			<GenderSelect {...props} />
		</div>
	</div>
);

// Who the user is in the league, named and drawn like the league's other GMs
export const GmFields = (props: Props) => {
	useDrawnDefaults(props);
	return (
		<div className="mb-3">
			<div className="form-label">{copy.userGm.title}</div>
			<Identity {...props} />
			<div className="text-body-secondary">{copy.userGm.tip}</div>
		</div>
	);
};
