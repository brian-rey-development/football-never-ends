import { useState } from "react";
import type { View } from "@fne/contract";
import { Button, Dialog, Stack, Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useLocal } from "../../util/local.ts";
import { defenseLabel, offenseLabel } from "../Coach/labels.ts";

type Coach = View<"coaches">["available"][number];

const TEXT = copy.coaches.hire;

const Body = ({ coach, tid }: { coach: Coach; tid: number | undefined }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const team = tid === undefined ? undefined : teamInfoCache[tid];
	return (
		<Stack>
			<p>
				{fill(TEXT.body, {
					name: fullName(coach),
					team: team ? `${team.region} ${team.name}` : "",
					offense: offenseLabel(coach.scheme).toLowerCase(),
					defense: defenseLabel(coach.scheme).toLowerCase(),
				})}
			</p>
			<Text tone="sub" as="p">
				{TEXT.estimate} {TEXT.replace}
			</Text>
		</Stack>
	);
};

const Footer = ({
	coach,
	busy,
	error,
	onHire,
	onClose,
}: {
	coach: Coach;
	busy: boolean;
	error: string | undefined;
	onHire: () => void;
	onClose: () => void;
}) => (
	<>
		{error ? (
			<Text tone="alert" as="p" role="alert">
				{error}
			</Text>
		) : null}
		<Button variant="primary" onClick={onHire} busy={busy}>
			{fill(busy ? TEXT.working : TEXT.confirm, { name: fullName(coach) })}
		</Button>
		<Button onClick={onClose}>{TEXT.cancel}</Button>
	</>
);

const useHire = (coach: Coach | undefined, onClose: () => void) => {
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);
	const hire = async () => {
		if (!coach) {
			return;
		}
		setBusy(true);
		const result = await toWorker("main", "hireHeadCoach", coach.eid);
		if (result.ok) {
			await realtimeUpdate([], helpers.leagueUrl(["staff"]));
			return;
		}
		setError(result.error);
		setBusy(false);
	};
	const close = () => {
		setError(undefined);
		onClose();
	};
	return { error, busy, hire, close };
};

export const HireDialog = ({
	coach,
	userTid,
	onClose,
}: {
	coach: Coach | undefined;
	userTid: number | undefined;
	onClose: () => void;
}) => {
	const { error, busy, hire, close } = useHire(coach, onClose);
	return (
		<Dialog
			open={coach !== undefined}
			onClose={close}
			title={coach ? fill(TEXT.title, { name: fullName(coach) }) : ""}
			footer={
				coach ? (
					<Footer
						coach={coach}
						busy={busy}
						error={error}
						onHire={() => void hire()}
						onClose={close}
					/>
				) : null
			}
		>
			{coach ? <Body coach={coach} tid={userTid} /> : null}
		</Dialog>
	);
};
