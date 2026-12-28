/** A typed amount is positive, has at most two decimals and is safe to store in paise. */
export const isValidAmount = value => /^\d+(\.\d{1,2})?$/.test(value) && Number(value) > 0 &&
  Number.isSafeInteger(Math.round(Number(value) * 100));
