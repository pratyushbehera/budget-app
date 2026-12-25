// Log a fixed operation label and error class, never request payloads or bank details.
module.exports = function reportError(operation, error) {
  const name = error?.name;
  const kind = typeof name === 'string' && /^[A-Za-z]{1,40}Error$/.test(name) ? name : 'Error';
  process.stderr.write(`${JSON.stringify({ operation, kind })}\n`);
};
