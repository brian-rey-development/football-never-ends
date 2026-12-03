import { showNotification } from "../util/showNotification.ts";
import { toWorker } from "../util/toWorker.ts";
import { useRef, useState } from "react";
import type { WorkerApi } from "@fne/contract";
import { FootballNegotiation } from "./FootballNegotiation.tsx";
import { Dialog } from "@fne/ui";
import { copy } from "../copy.ts";

type NegotiationModalProps = Exclude<
	Awaited<ReturnType<WorkerApi["main"]["getNegotiationProps"]>>,
	string
>;

export const NegotiationModal = ({
	close,
	negotiationProps,
	show,
}: {
	close: () => void;
	negotiationProps: NegotiationModalProps | undefined;
	show: boolean;
}) => {
	return (
		<Dialog open={show} onClose={close} label={copy.negotiationModal.label}>
			{negotiationProps?.footballEstimate ? (
				<FootballNegotiation
					props={negotiationProps}
					estimate={negotiationProps.footballEstimate}
					close={close}
				/>
			) : null}
		</Dialog>
	);
};

export const useNegotiationModal = () => {
	const [state, setState] = useState<
		| {
				status: "loaded";
				props: NegotiationModalProps;
				show: boolean;
		  }
		| {
				status: "init";
		  }
	>({
		status: "init",
	});

	const show = state.status === "loaded" && state.show;

	const loadingPid = useRef<number | undefined>(undefined);

	const props = {
		close: () => {
			if (show) {
				setState((state) => {
					if (state.status === "loaded") {
						return { ...state, show: false };
					}

					return state;
				});
			}
		},
		negotiationProps: state.status === "loaded" ? state.props : undefined,
		show,
	};

	return {
		negotiate: async (pid: number) => {
			loadingPid.current = pid;

			const newProps = await toWorker("main", "getNegotiationProps", pid);

			if (loadingPid.current !== pid) {
				// Must have clicked another button
				return;
			}

			if (typeof newProps === "string") {
				showNotification({
					type: "error",
					text: newProps,
				});
			} else {
				setState({
					status: "loaded",
					props: newProps,
					show: true,
				});
			}
		},
		props,
	};
};
