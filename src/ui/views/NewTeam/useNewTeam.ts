import { useState, type SubmitEvent } from "react";
import type { View } from "@fne/contract";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";

type Props = View<"newTeam">;

const titleOf = ({ expansion, disabled, otherTeamsWantToHire }: Props) => {
	if (expansion && disabled) {
		return copy.newTeam.titles.expansion;
	}
	if (expansion) {
		return copy.newTeam.titles.switchExpansion;
	}
	return otherTeamsWantToHire
		? copy.newTeam.titles.offers
		: copy.newTeam.titles.newTeam;
};

const submitTextOf = (props: Props, godMode: boolean, stays: boolean) => {
	if (props.expansion) {
		return copy.newTeam.submit.expansion;
	}
	if (godMode) {
		return copy.newTeam.submit.godMode;
	}
	return stays ? copy.newTeam.submit.decline : copy.newTeam.submit.accept;
};

// The pick, the submit and the wording every version of the page shares
export const useNewTeam = (props: Props) => {
	const { godMode, userTid } = useLocal(["godMode", "userTid"]);
	const [tid, setTid] = useState<number | undefined>(props.teams?.[0]?.tid);
	const [submitting, setSubmitting] = useState(false);
	if (tid === undefined && props.teams?.[0]) {
		setTid(props.teams[0].tid);
	}
	const submit = async (event: SubmitEvent) => {
		event.preventDefault();
		if (tid === undefined) {
			return;
		}
		setSubmitting(true);
		try {
			await toWorker("main", "switchTeam", tid);
			realtimeUpdate(
				[],
				props.expansion
					? helpers.leagueUrl(["protect_players"])
					: helpers.leagueUrl([]),
			);
		} catch (error) {
			setSubmitting(false);
			throw error;
		}
	};
	return {
		tid,
		setTid,
		submitting,
		submit,
		title: titleOf(props),
		submitText: submitTextOf(props, godMode, tid === userTid),
	};
};
