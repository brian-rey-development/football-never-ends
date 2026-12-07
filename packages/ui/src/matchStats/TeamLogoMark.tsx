const LOGO_CLASS = { linescore: "mc-ls-logo", compare: "mc-cmp-logo" } as const;

export type LogoSize = keyof typeof LOGO_CLASS;

// A team logo as a decorative image, or an empty slot of the same size when the team has none, so rows line up either way
export const TeamLogoMark = ({
	imgURL,
	size,
}: {
	imgURL: string | undefined;
	size: LogoSize;
}) =>
	imgURL ? (
		<img className={LOGO_CLASS[size]} src={imgURL} alt="" />
	) : (
		<span className={LOGO_CLASS[size]} />
	);
