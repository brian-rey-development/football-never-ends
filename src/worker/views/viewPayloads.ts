import type * as views from "./index.ts";

type ViewResult<Name extends keyof typeof views> = Awaited<
	ReturnType<(typeof views)[Name]["load"]>
>;

type Payloads = {
	[Name in keyof typeof views]: Exclude<
		ViewResult<Name>,
		void | { redirectUrl: string } | { errorMessage: string }
	>;
};

declare module "@fne/contract" {
	interface ViewPayloads extends Payloads {}
}
