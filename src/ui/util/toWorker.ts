import { promiseWorker } from "./promiseWorker.ts";
import type { WorkerApi, WorkerApiCategory } from "@fne/contract";
import { registerGlobal } from "../../common/registerGlobal.ts";

type API = WorkerApi;

// https://stackoverflow.com/a/70818666/786644
type ParametersUnconstrained<T> = T extends (...args: infer P) => unknown
	? P
	: never;
type ReturnTypeUnconstrained<T> = T extends (...args: never[]) => infer P
	? P
	: never;

export const toWorker = <
	Type extends WorkerApiCategory,
	Name extends keyof API[Type],
	Func extends API[Type][Name],
>(
	type: Type,
	name: Name,
	param: ParametersUnconstrained<Func>[0],
): Promise<ReturnTypeUnconstrained<Func>> => {
	// The worker answers with the return type of the function that was named
	return promiseWorker.postMessage([type, name, param]) as Promise<
		ReturnTypeUnconstrained<Func>
	>;
};

registerGlobal({ toWorker });
