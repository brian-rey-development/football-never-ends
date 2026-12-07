import { helpers } from "../../util/helpers.ts";

export const THOUSANDS_PER_MILLION = 1000;

export const money = (thousands: number) =>
	helpers.formatCurrency(thousands / THOUSANDS_PER_MILLION, "M");

// Contracts, payrolls and cap space come from the worker in millions
export const moneyMillions = (millions: number) =>
	money(millions * THOUSANDS_PER_MILLION);

const MINUS = "−";

// A figure that can fall below zero, such as cap space after a signing, with a real minus sign
export const moneySigned = (thousands: number) =>
	thousands < 0 ? `${MINUS}${money(-thousands)}` : money(thousands);
