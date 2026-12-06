import { useEffect, useState } from "react";
import { Button, Cluster, Stack, Text, type TextTone } from "@fne/ui";
import { GAME_NAME } from "../../../common/constants.ts";
import { copy, fill } from "../../copy.ts";

const T = copy.globalSettings.storage;

type Status = "enabled" | "disabled" | "failed" | "loading" | "unsupported";

const TONE: Record<Status, TextTone | undefined> = {
	enabled: "better",
	disabled: "worse",
	failed: "worse",
	loading: undefined,
	unsupported: undefined,
};

const SHOWS_ENABLE = new Set<Status>(["loading", "disabled", "failed"]);

const readStatus = async (): Promise<Status> => {
	if (!navigator.storage?.persisted) {
		return "unsupported";
	}
	return (await navigator.storage.persisted()) ? "enabled" : "disabled";
};

// Some browsers refuse without saying why, so a refusal reads as failed
const requestPersist = async (): Promise<Status> => {
	if (!navigator.storage?.persist) {
		return "unsupported";
	}
	return (await navigator.storage.persist()) ? "enabled" : "failed";
};

const useStorageStatus = () => {
	const [status, setStatus] = useState<Status>("loading");
	useEffect(() => {
		let mounted = true;
		void readStatus().then((next) => {
			if (mounted) {
				setStatus(next);
			}
		});
		return () => {
			mounted = false;
		};
	}, []);
	const enable = async () => {
		setStatus("loading");
		setStatus(await requestPersist());
	};
	return { status, enable };
};

const Storage = () => {
	const { status, enable } = useStorageStatus();
	return (
		<Stack gap="sm">
			<p>{fill(T.intro, { game: GAME_NAME })}</p>
			<p>
				{T.status} <Text tone={TONE[status]}>{T.statuses[status]}</Text>
			</p>
			{status === "failed" ? (
				<p>{fill(T.failedHelp, { game: GAME_NAME })}</p>
			) : null}
			{SHOWS_ENABLE.has(status) ? (
				<Cluster>
					<Button disabled={status === "loading"} onClick={enable}>
						{T.enable}
					</Button>
				</Cluster>
			) : null}
		</Stack>
	);
};

export default Storage;
