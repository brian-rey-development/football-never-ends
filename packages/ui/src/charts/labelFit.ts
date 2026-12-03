// Bold value labels in --text-xs run about this wide per character, a deliberate overestimate so a fit is never claimed when the glyphs would touch
const VALUE_CHAR_WIDTH = 7.5;
const VALUE_PADDING = 6;

export const fitsSlot = (texts: readonly string[], slot: number) =>
	texts.every((text) => text.length * VALUE_CHAR_WIDTH + VALUE_PADDING <= slot);

// When neighbouring labels would touch, every other one gives way, the way a crowded axis thins its ticks
export const givesWay = (index: number, crowded: boolean) =>
	crowded && index % 2 === 1;
