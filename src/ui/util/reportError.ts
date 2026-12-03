export type ErrorMetadata = Record<string, Record<string, string>>;

export const reportError = (error: unknown, metadata?: ErrorMetadata) => {
	if (metadata) {
		console.error(error, metadata);
		return;
	}
	console.error(error);
};
