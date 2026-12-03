// Vitest's defaults are 5 s for a test and 10 s for a hook, sized for unit tests
// that touch nothing. Creating a football league takes 2 to 3 s on an idle
// machine and three times that when other workers or another process compete
// for the cores, so every test that builds a league or simulates days names its
// own budget.
export const LEAGUE_SETUP_TIMEOUT_MS = 120_000;
export const SIMULATION_TIMEOUT_MS = 120_000;
export const SAMPLING_TIMEOUT_MS = 60_000;
