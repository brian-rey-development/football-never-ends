export type Screen = "default" | "teams" | "settings";

export const animationVariants = {
	visible: {
		x: 0,
		transition: { duration: 0.25, ease: "easeInOut" },
	},
	left: {
		x: "-100vw",
		transition: { duration: 0.25, ease: "easeInOut" },
	},
	right: {
		x: "100vw",
		transition: { duration: 0.25, ease: "easeInOut" },
	},
} as const;

export const SUB_PAGE_MOTION = {
	variants: animationVariants,
	initial: "right",
	animate: "visible",
	exit: "right",
} as const;
