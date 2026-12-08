export function isCoarsePointer(): boolean {
	return (
		typeof window.matchMedia === "function" &&
		window.matchMedia("(pointer:coarse)").matches
	);
}
