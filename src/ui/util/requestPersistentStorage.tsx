import { useState } from "react";
import { showNotification } from "./showNotification.ts";
import { copy } from "../copy.ts";

const T = copy.persistentStorage;

const PersistentStorageNotification = () => {
	const [status, setStatus] = useState<"init" | "waiting" | "success" | "fail">(
		"init",
	);

	let contents;
	if (status === "success") {
		contents = (
			<>
				<b className="text-success">{T.successLabel}</b> {T.settingsHint}
			</>
		);
	} else if (status === "fail") {
		contents = (
			<>
				<b className="text-danger">{T.failLabel}</b> {T.settingsHint}
			</>
		);
	} else {
		contents = (
			<>
				<div>{T.explanation}</div>
				<button
					className="btn btn-primary mt-2"
					disabled={status === "waiting"}
					onClick={async () => {
						setStatus("waiting");
						const result = await navigator.storage.persist();
						if (result) {
							setStatus("success");
						} else {
							setStatus("fail");
						}
					}}
				>
					{T.enable}
				</button>
			</>
		);
	}

	return (
		<>
			<b>{T.title}</b>
			<div className="mt-2">{contents}</div>
		</>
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
