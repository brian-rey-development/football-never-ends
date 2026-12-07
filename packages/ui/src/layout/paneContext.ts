import { createContext, use } from "react";

// A workspace pane is about half a page wide, so controls built for a full row, such as a filter bar, take their narrow form inside one
export const PaneContext = createContext(false);

export const useInPane = () => use(PaneContext);
