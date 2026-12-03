// Every judgment constant of the memory hooks. None of them was calibrated
// against simulated play yet, see risk 4 of the steps 4 and 6 plan.

// A trade's valence is the AI's own value change, so dv / DV_FOR_FULL_VALENCE
// reaches 1 at a deal the AI loved
export const DV_FOR_FULL_VALENCE = 10;
export const TRADE_BASE_INTENSITY = 0.3;
export const TRADE_VALENCE_INTENSITY = 0.4;

// The game answers "What, are you crazy?!" below this value change
export const INSULTING_DV = -5;
export const INSULT_INTENSITY = 0.25;
export const CLOSE_CALL_INTENSITY = 0.05;

export const INJURY_WATCH_WEEKS = 4;
export const SERIOUS_INJURY_GAMES = 8;
export const OUTPERFORM_MIN_GAIN = 8;
export const INJURY_VALENCE = -0.4;
export const INJURY_INTENSITY = 0.5;
export const OUTPERFORM_VALENCE = -0.3;
export const OUTPERFORM_INTENSITY = 0.4;
