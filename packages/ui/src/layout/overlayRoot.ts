import { createContext, useContext } from "react";

// A modal dialog sits in the browser's top layer, above anything later in the body whatever its z-index, so a tooltip or menu opened from inside one has to render inside that dialog to be seen
export const OverlayRootContext = createContext<HTMLElement | null>(null);

export const useOverlayRoot = (): HTMLElement =>
	useContext(OverlayRootContext) ?? document.body;
