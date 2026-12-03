import type { ChangeEvent, MouseEvent, SubmitEvent } from "react";
import type { View } from "@fne/contract";
import type { Phase } from "../../../common/types/phase.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { applyChange } from "./applyChange.ts";
import {
	adjustRatingsState,
	toggleContractVariable,
	type ChangeLike,
	type FormState,
	type SetFormState,
	type UpdatePlayer,
} from "./formState.ts";
import { savePlayer } from "./savePlayer.ts";

export type ActionContext = {
	props: View<"customizePlayer">;
	state: FormState;
	setState: SetFormState;
	autoPos: string;
	contractVariable: boolean;
	minContract: number;
	phase: Phase;
	season: number;
};

const setSaving = (setState: SetFormState, saving: boolean) => {
	setState((prevState) => ({
		...prevState,
		saving,
	}));
};

const submit = async (ctx: ActionContext, event: SubmitEvent) => {
	event.preventDefault();
	setSaving(ctx.setState, true);

	try {
		await savePlayer(ctx);
	} catch (error) {
		showNotification({
			type: "error",
			text: error.message,
			persistent: true,
		});
		setSaving(ctx.setState, false);
	}
};

const change = (
	setState: SetFormState,
	type: string,
	field: string,
	event: ChangeLike,
) => {
	const val = event.target.value;
	const checked = "checked" in event.target ? event.target.checked : undefined;

	setState((prevState) => applyChange(prevState, type, field, val, checked));
};

const randomizeFace = async (state: FormState, setState: SetFormState) => {
	const face = await toWorker("main", "generateFace", state.p.born.loc);

	setState((prevState) => {
		prevState.p.face = JSON.stringify(face, null, 2);
		return {
			...prevState,
			p: prevState.p,
		};
	});
};

export const makeFormActions = (ctx: ActionContext) => {
	const { setState } = ctx;
	const updateP: UpdatePlayer = (update) => {
		setState((prevState) => ({ ...prevState, p: update(prevState.p) }));
	};

	return {
		updateP,
		handleSubmit: (event: SubmitEvent) => submit(ctx, event),
		handleChange: (type: string, field: string, event: ChangeLike) => {
			change(setState, type, field, event);
		},
		handleContractVariableChange: () => {
			setState((prevState) =>
				toggleContractVariable(prevState, ctx.props.contractSeasons.start),
			);
		},
		handleChangeAppearanceOption: (event: ChangeEvent<HTMLSelectElement>) => {
			const value = event.target.value;
			setState((prevState) => ({ ...prevState, appearanceOption: value }));
		},
		randomizeFace: () => randomizeFace(ctx.state, setState),
		adjustRatings: (amount: number) => (event: MouseEvent) => {
			event.preventDefault();
			setState((prevState) =>
				adjustRatingsState(prevState, amount, ctx.autoPos),
			);
		},
	};
};
