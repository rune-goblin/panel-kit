import { isNum } from "../lib/numbers.js";

/** Where a slider sits: at its box's number, else at `rest`, else at a default that is a number. undefined: it stays. */
export const sliderPlace = ({ value, rest, placeholder }) => [value, rest, placeholder].find(isNum);
