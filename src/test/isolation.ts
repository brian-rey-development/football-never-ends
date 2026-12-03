import { afterAll } from "vitest";
import { resetTestState } from "./resetState.ts";

// Setup files run before each test file is collected, so this is before any spy the file makes at its top level
resetTestState();
afterAll(resetTestState);
