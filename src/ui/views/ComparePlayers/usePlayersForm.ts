import { useEffect, useState } from "react";
import type { View } from "@fne/contract";
import { toWorker } from "../../util/toWorker.ts";
import type { PlayerInfoForName } from "../CustomizePlayer/RelativesForm.tsx";
import { appended, infosOf } from "./form.ts";

type LoadState = "init" | "loading" | "done";

type Props = Pick<
	View<"comparePlayers">,
	"initialAvailablePlayers" | "players"
>;

export const usePlayersForm = ({ initialAvailablePlayers, players }: Props) => {
	const [loadState, setLoadState] = useState<LoadState>("init");
	const [allPlayers, setAllPlayers] = useState<PlayerInfoForName[]>();
	const [infos, setInfos] = useState(() => infosOf(players));
	const available = allPlayers ?? initialAvailablePlayers;

	// The backend may change a player or season while validating the submit
	useEffect(() => setInfos(infosOf(players)), [players]);

	const loadRetired = async () => {
		setLoadState("loading");
		try {
			setAllPlayers(await toWorker("main", "loadRetiredPlayers", undefined));
			setLoadState("done");
		} catch (error) {
			setLoadState("init");
			throw error;
		}
	};

	return {
		infos,
		available,
		loadState,
		loadRetired,
		update: setInfos,
		add: () => setInfos((previous) => appended(previous, available)),
	};
};
