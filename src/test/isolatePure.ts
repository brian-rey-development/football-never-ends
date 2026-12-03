import { afterAll } from "vitest";
import { resetPureState } from "./resetPure.ts";

resetPureState();
afterAll(resetPureState);
