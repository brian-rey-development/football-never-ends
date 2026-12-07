import type { View } from "@fne/contract";
import { ProfileLayout } from "@fne/ui";
import { usePlayerPage } from "./Profile.tsx";

const Player = (props: View<"player">) => {
	const page = usePlayerPage(props);
	return (
		<ProfileLayout
			key={props.player.pid}
			identity={page.identity}
			accent={page.accent}
			side={page.side}
			main={page.main}
		/>
	);
};

export default Player;
