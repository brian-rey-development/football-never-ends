import clsx from "clsx";
import { DEFAULT_TEAM_COLORS } from "../../../../common/constants.ts";
import type { PersonInput, PersonSex } from "../../../util/flatFace/engine.ts";
import {
	personFromCoach,
	personFromGm,
	personFromOwner,
	type StaffMember,
} from "../../../util/flatFace/fromFace.ts";
import { FlatFace } from "./FlatFace.tsx";
import { PlayerPicture, type PlayerPictureProps } from "./PlayerPicture.tsx";

type StaffRole = "gm" | "coach" | "owner";

type StaffSubject = {
	kind: "staff";
	post: StaffRole;
	person: StaffMember;
	// The team's base, trim and accent, which a head coach wears
	colors?: [string, string, string];
	abbrev?: string;
	// The team logo a head coach wears on the chest
	logo?: string;
	// Needed with a birth year to show how old the person looks
	season?: number;
};

// The user's own GM, drawn from a seed the user can redraw
type UserSubject = { kind: "user"; seed: number; sex: PersonSex };

export type AvatarFrame = "sm" | "md" | "lg";

type AvatarSubject =
	| ({ kind: "player" } & PlayerPictureProps)
	| StaffSubject
	| UserSubject;

export type AvatarProps = AvatarSubject & {
	// Sets the face in the round frame of the lists, in the size of its row
	frame?: AvatarFrame;
};

const FRAME_CLASS: Record<AvatarFrame, string | undefined> = {
	sm: "ds-avatar-sm",
	md: undefined,
	lg: "ds-avatar-lg",
};

const staffInput = ({
	post,
	person,
	colors = DEFAULT_TEAM_COLORS,
	abbrev,
	season,
}: StaffSubject): PersonInput => {
	switch (post) {
		case "coach":
			return personFromCoach(person, colors, abbrev, season);
		case "owner":
			return personFromOwner(person, season);
		case "gm":
			return personFromGm(person);
	}
};

// Staff and the user's GM are drawn in the same frame, so a screen can mix them
const StaffFace = ({ input, logo }: { input: PersonInput; logo?: string }) => (
	<div className="ds-gm-face ds-gm-face-flat">
		<FlatFace input={input} logo={logo} />
	</div>
);

const Portrait = (props: AvatarSubject) => {
	switch (props.kind) {
		case "player":
			return <PlayerPicture {...props} />;
		case "staff":
			return <StaffFace input={staffInput(props)} logo={props.logo} />;
		case "user":
			return (
				<StaffFace input={{ seed: props.seed, sex: props.sex, role: "gm" }} />
			);
	}
};

// The one way a person is drawn on screen: a player, a member of a front office, or the user's GM
export const Avatar = (props: AvatarProps) =>
	props.frame ? (
		<span className={clsx("ds-avatar", FRAME_CLASS[props.frame])}>
			<Portrait {...props} />
		</span>
	) : (
		<Portrait {...props} />
	);
