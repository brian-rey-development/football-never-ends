import type { Settings } from "../../../common/settingsTypes.ts";
import { NewLeagueSettings } from "../Settings/index.tsx";

type Props = {
	onBack: (settings: Settings) => void;
	onSave: (settings: Settings) => void | Promise<void>;
	initial: Settings;
	saveText: string;
	hasPlayers: boolean;
};

const CustomizeSettings = (props: Props) => (
	<NewLeagueSettings
		initialSettings={props.initial}
		onSave={props.onSave}
		newLeague={{
			hasPlayers: props.hasPlayers,
			saveText: props.saveText,
			onBack: props.onBack,
		}}
	/>
);

export default CustomizeSettings;
