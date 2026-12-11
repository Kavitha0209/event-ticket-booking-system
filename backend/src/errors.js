/** Error carrying an HTTP status so routes can map failures to clear responses. */
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
module.exports = { HttpError };
