import {
	Avatar,
	type AvatarFrame,
} from "../../components/domain/avatar/Avatar.tsx";
import type { StaffMember } from "../../util/flatFace/fromFace.ts";
import { useLocal } from "../../util/local.ts";

// A head coach wears the colors of the team he works for, and a coach without a team the default ones
export const CoachFace = ({
	person,
	tid,
	frame,
}: {
	person: StaffMember;
	tid: number | undefined;
	frame?: AvatarFrame;
}) => {
	const { teamInfoCache, season } = useLocal(["teamInfoCache", "season"]);
	const team = tid === undefined ? undefined : teamInfoCache[tid];
	return (
		<Avatar
			kind="staff"
			person={person}
			post="coach"
			colors={team?.colors}
			abbrev={team?.abbrev}
			logo={team?.imgURLSmall ?? team?.imgURL}
			season={season}
			frame={frame}
		/>
	);
};
