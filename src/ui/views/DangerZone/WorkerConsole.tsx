import { useState } from "react";
import useLocalStorageState from "use-local-storage-state";
import { Button, FormField, Notice, Stack, Text, TextArea } from "@fne/ui";
import { ActionButton } from "../../components/ActionButton.tsx";
import { copy, fill } from "../../copy.ts";
import {
	confirmConsequence,
	leagueName,
} from "../../util/confirmConsequence.tsx";
import { copyToClipboard } from "../../util/copyToClipboard.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { Block } from "./Block.tsx";

const COPY = copy.dangerZone.workerConsole;

const CODE_ROWS = 10;
const OUTPUT_ROWS = 8;

type Status =
	| { type: "init" | "running" | "done" }
	| { type: "error"; error: Error };

const LogOutput = ({ value }: { value: string }) => {
	const [text, setText] = useState(value);
	const copyOutput = async () => {
		if (await copyToClipboard(text)) {
			showNotification({ text: COPY.copied, type: "info" });
		}
	};
	return (
		<Stack gap="sm">
			<FormField label={COPY.output}>
				<TextArea
					label={COPY.output}
					value={text}
					onChange={(event) => setText(event.target.value)}
					rows={OUTPUT_ROWS}
					mono
				/>
			</FormField>
			<div>
				<Button onClick={copyOutput}>{COPY.copy}</Button>
			</div>
		</Stack>
	);
};

const Outcome = ({ status }: { status: Status }) => {
	if (status.type === "error") {
		return <Text tone="alert">{COPY.error}</Text>;
	}
	return status.type === "done" ? <Text tone="win">{COPY.done}</Text> : null;
};

const Result = ({
	status,
	logOutput,
}: {
	status: Status;
	logOutput: string | undefined;
}) => (
	<>
		{status.type === "error" ? (
			<Text tone="alert" as="p">
				{status.error.message}
			</Text>
		) : null}
		{logOutput === undefined ? null : <LogOutput value={logOutput} />}
	</>
);

const WorkerConsole = ({ godMode }: { godMode: boolean }) => {
	const [logOutput, setLogOutput] = useState<undefined | string>();
	const [status, setStatus] = useState<Status>({ type: "init" });
	const [code, setCode] = useLocalStorageState("worker-console-code", {
		defaultValue: "",
	});
	const disabled = status.type === "running" || !godMode;

	const runCode = async () => {
		const confirmed = await confirmConsequence({
			title: fill(COPY.confirm.title, { league: leagueName() }),
			consequences: COPY.confirm.lines,
			confirmLabel: COPY.run,
		});
		if (!confirmed) {
			return;
		}
		setStatus({ type: "running" });
		setLogOutput(undefined);
		try {
			setLogOutput(await toWorker("main", "evalOnWorker", code));
		} catch (error) {
			console.error(error);
			setStatus({ type: "error", error });
			return;
		}
		setStatus({ type: "done" });
	};

	const edit = (next: string) => {
		setCode(next);
		if (status.type === "done") {
			setStatus({ type: "init" });
		}
	};

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				runCode();
			}}
		>
			<Block
				title={COPY.title}
				desc={COPY.desc}
				note={<Notice tone="danger">{COPY.warning}</Notice>}
				fields={
					<FormField label={COPY.code}>
						<TextArea
							label={COPY.code}
							value={code}
							onChange={(event) => edit(event.target.value)}
							rows={CODE_ROWS}
							disabled={disabled}
							mono
						/>
					</FormField>
				}
				result={<Result status={status} logOutput={logOutput} />}
			>
				<Outcome status={status} />
				<ActionButton
					type="submit"
					disabled={!godMode}
					reason={copy.terms.unavailable.godMode}
					processing={status.type === "running"}
				>
					{COPY.run}
				</ActionButton>
			</Block>
		</form>
	);
};

export default WorkerConsole;
