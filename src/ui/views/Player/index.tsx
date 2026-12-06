import type { View } from "@fne/contract";
import { PlayerProfile } from "./Profile.tsx";

const Player = ({
	events,
	feats,
	franchise,
	player,
	profile,
	scoutingReport,
	teamColors,
	teamJersey,
	teamName,
	teamURL,
	willingToSign,
}: View<"player">) => {
	return (
		<PlayerProfile
			player={player}
			profile={profile}
			scoutingReport={scoutingReport}
			events={events}
			feats={feats}
			teamColors={teamColors}
			teamJersey={teamJersey}
			teamName={teamName}
			teamURL={teamURL}
			franchise={franchise}
			willingToSign={willingToSign}
		/>
	);
};

export default Player;
