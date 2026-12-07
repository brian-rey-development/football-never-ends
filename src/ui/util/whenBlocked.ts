export const whenBlocked = (reason: string | undefined) =>
	reason === undefined ? {} : { disabled: true, reason };
