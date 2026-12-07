import { confirmable, createConfirmation } from "react-confirm";
import { Button, Dialog, Stack } from "@fne/ui";
import { copy } from "../copy.ts";
import { focusOnMount } from "./refCallbacks.ts";
import { local } from "./local.ts";

type Request = {
	title: string;
	consequences: readonly string[];
	confirmLabel: string;
};

const Confirm = confirmable<Request, boolean>(
	({ show, proceed, title, consequences, confirmLabel }) => (
		<Dialog
			open={show}
			onClose={() => proceed(false)}
			size="sm"
			title={title}
			footer={
				<>
					<Button onClick={() => proceed(false)} ref={focusOnMount}>
						{copy.buttons.cancel}
					</Button>
					<Button variant="danger" onClick={() => proceed(true)}>
						{confirmLabel}
					</Button>
				</>
			}
		>
			<Stack gap="sm">
				{consequences.map((line) => (
					<p key={line}>{line}</p>
				))}
			</Stack>
		</Dialog>
	),
);

const ask = createConfirmation(Confirm);

// A confirmation for an action that cannot be undone. The title names what the action touches and the body states what it does, so the choice is made on the consequence and not on a bare "Are you sure?"
export const confirmConsequence = (request: Request) => ask(request);

// The league a confirmation names: the user's team and the season it is in
export const leagueName = () => {
	const { teamInfoCache, userTid, season } = local.getState();
	const team = teamInfoCache[userTid];
	return team ? `${team.region} ${team.name} ${season}` : String(season);
};
