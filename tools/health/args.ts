export type HealthArgs = {
	update: boolean;
	tests: boolean;
	perf: boolean;
	allowIncrease: string | undefined;
};

const ALLOW_FLAG = "--allow-increase";

const readAllowIncrease = (argv: readonly string[]) => {
	const index = argv.findIndex(
		(arg) => arg === ALLOW_FLAG || arg.startsWith(`${ALLOW_FLAG}=`),
	);
	if (index === -1) {
		return undefined;
	}
	const arg = argv[index]!;
	const reason = arg.includes("=")
		? arg.slice(ALLOW_FLAG.length + 1)
		: argv[index + 1];
	if (!reason || reason.startsWith("--")) {
		throw new Error(
			`${ALLOW_FLAG} needs a reason, for example ${ALLOW_FLAG}="why"`,
		);
	}
	return reason;
};

export const parseArgs = (argv: readonly string[]): HealthArgs => ({
	update: argv.includes("--update"),
	tests: argv.includes("--tests"),
	perf: argv.includes("--perf"),
	allowIncrease: readAllowIncrease(argv),
});
