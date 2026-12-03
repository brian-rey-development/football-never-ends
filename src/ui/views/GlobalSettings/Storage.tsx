import clsx from "clsx";
import { type MouseEvent, useCallback, useEffect, useState } from "react";
import { GAME_NAME } from "../../../common/constants.ts";
import { copy, fill } from "../../copy.ts";

const T = copy.globalSettings.storage;

const STATUS_TEXT = {
	enabled: T.statuses.enabled,
	disabled: T.statuses.disabled,
	failed: T.statuses.failed,
	"loading...": T.statuses.loading,
	"not supported by your browser": T.statuses.unsupported,
} as const;

const Storage = () => {
	const [status, setStatus] = useState<
		| "enabled"
		| "disabled"
		| "failed"
		| "loading..."
		| "not supported by your browser"
	>("loading...");

	useEffect(() => {
		let mounted = true;

		const check = async () => {
			if (navigator.storage?.persisted) {
				const persisted = await navigator.storage.persisted();

				if (!mounted) {
					return;
				}

				if (persisted) {
					setStatus("enabled");
				} else {
					setStatus("disabled");
				}
			} else {
				setStatus("not supported by your browser");
			}
		};

		check();

		return () => {
			mounted = false;
		};
	}, []);

	const onClick = useCallback(async (event: MouseEvent) => {
		event.preventDefault();

		if (navigator.storage?.persist) {
			setStatus("loading...");

			const persisted = await navigator.storage.persist();
			if (persisted) {
				setStatus("enabled");
			} else {
				// https://stackoverflow.com/questions/51657388/request-persistent-storage-permissions
				setStatus("failed");
			}
		} else {
			setStatus("not supported by your browser");
		}
	}, []);

	return (
		<>
			<p>{fill(T.intro, { game: GAME_NAME })}</p>
			<p>
				{T.status}{" "}
				<span
					className={clsx({
						"text-success": status === "enabled",
						"text-danger": status === "disabled" || status === "failed",
					})}
				>
					{STATUS_TEXT[status]}
				</span>
			</p>
			{status === "failed" ? (
				<p>{fill(T.failedHelp, { game: GAME_NAME })}</p>
			) : null}
			{status === "loading..." ||
			status === "disabled" ||
			status === "failed" ? (
				<button
					className="btn btn-secondary"
					disabled={status === "loading..."}
					onClick={onClick}
				>
					{T.enable}
				</button>
			) : null}
		</>
	);
};

export default Storage;
