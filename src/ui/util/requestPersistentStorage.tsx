import { useState } from "react";
import { showNotification } from "./showNotification.ts";
import { Button, Cluster, Stack, Text } from "@fne/ui";
import { copy } from "../copy.ts";

const T = copy.persistentStorage;

const PersistentStorageNotification = () => {
	const [status, setStatus] = useState<"init" | "waiting" | "success" | "fail">(
		"init",
	);

	const enable = async () => {
		setStatus("waiting");
		const result = await navigator.storage.persist();
		setStatus(result ? "success" : "fail");
	};

	let contents;
	if (status === "success") {
		contents = (
			<>
				<b>
					<Text tone="win">{T.successLabel}</Text>
				</b>{" "}
				{T.settingsHint}
			</>
		);
	} else if (status === "fail") {
		contents = (
			<>
				<b>
					<Text tone="alert">{T.failLabel}</Text>
				</b>{" "}
				{T.settingsHint}
			</>
		);
	} else {
		contents = (
			<Stack gap="sm">
				<div>{T.explanation}</div>
				<Cluster>
					<Button
						variant="primary"
						disabled={status === "waiting"}
						onClick={enable}
					>
						{T.enable}
					</Button>
				</Cluster>
			</Stack>
		);
	}

	return (
		<Stack gap="sm">
			<b>{T.title}</b>
			<div>{contents}</div>
		</Stack>
	);
};

export const requestPersistentStorage = async () => {
	if (
		navigator.storage &&
		navigator.storage.persist &&
		navigator.storage.persisted
	) {
		let persisted = await navigator.storage.persisted();

		if (!persisted) {
			try {
				if (navigator.permissions && navigator.permissions.query) {
					const permission = await navigator.permissions.query({
						name: "persistent-storage",
					});

					// If possible to get persistent storage without prompting the user, do it!
					if (permission.state === "granted") {
						persisted = await navigator.storage.persist();
					}

					if (!persisted || permission.state === "prompt") {
						showNotification({
							extraClass: "",
							type: "info",
							text: <PersistentStorageNotification />,
							persistent: true,
						});
					}
				}
			} catch (error) {
				// Old browsers might error if they don't recognize the "persistent-storage" permission, but who cares
				console.error(error);
			}
		}
	}
};
