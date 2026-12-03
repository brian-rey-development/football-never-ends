// Built from code points so the dashes themselves never appear in source
export const DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]|--`);
