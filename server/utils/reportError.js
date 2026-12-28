// Log a fixed operation label, error class and error code, never messages, request payloads or bank details.
module.exports = function reportError(operation, error) {
  const name = error?.name;
  const kind = typeof name === 'string' && /^[A-Za-z]{1,40}Error$/.test(name) ? name : 'Error';
  const entry = { operation, kind };
  if (typeof error?.code === 'string' && /^[A-Z][A-Z_]{1,39}$/.test(error.code)) entry.code = error.code;
  if (Number.isInteger(error?.responseCode)) entry.status = error.responseCode;
  process.stderr.write(`${JSON.stringify(entry)}\n`);
};
