import { useState } from "react";
import { Button, Cluster, Dialog, Stack } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useLocal } from "../../util/local.ts";

type Coach = { eid: number; firstName: string; lastName: string };

const TEXT = copy.coaches.hire;

const BodyText = ({
	coach,
	tid,
}: {
	coach: Coach;
	tid: number | undefined;
}) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const team = tid === undefined ? undefined : teamInfoCache[tid];
	return (
		<p>
			{fill(TEXT.body, {
				name: fullName(coach),
				team: team ? `${team.region} ${team.name}` : "",
			})}
		</p>
	);
};

const Confirm = ({
	coach,
	userTid,
	onClose,
}: {
	coach: Coach;
	userTid: number | undefined;
	onClose: () => void;
}) => {
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);
	const hire = async () => {
		setBusy(true);
		const result = await toWorker("main", "hireHeadCoach", coach.eid);
		if (result.ok) {
			await realtimeUpdate([], helpers.leagueUrl(["staff"]));
			return;
		}
		setError(result.error);
		setBusy(false);
	};
	return (
		<Stack>
			<h2 className="ds-dialog-title">{TEXT.title}</h2>
			<BodyText coach={coach} tid={userTid} />
			{error ? (
				<p className="ds-alert-text" role="alert">
					{error}
				</p>
			) : null}
			<Cluster>
				<Button variant="primary" onClick={hire} disabled={busy}>
					{busy ? TEXT.working : TEXT.confirm}
				</Button>
				<Button onClick={onClose}>{TEXT.cancel}</Button>
			</Cluster>
		</Stack>
	);
};

export const HireDialog = ({
	coach,
	userTid,
	onClose,
}: {
	coach: Coach | undefined;
	userTid: number | undefined;
	onClose: () => void;
}) => (
	<Dialog open={coach !== undefined} onClose={onClose} label={TEXT.title}>
		{coach ? (
			<Confirm coach={coach} userTid={userTid} onClose={onClose} />
		) : null}
	</Dialog>
);
