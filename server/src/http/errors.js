export function httpError(status, code, publicMessage) {
  const error = new Error(code);
  error.status = status;
  error.code = code;
  error.publicMessage = publicMessage;
  return error;
}

export function notFound(_req, res) {
  res.status(404).type("application/problem+json").json({
    type: "about:blank",
    title: "Not Found",
    status: 404,
    code: "not_found",
  });
}

export function errorHandler(error, req, res, _next) {
  const status = Number.isInteger(error.status) ? error.status : 500;
  const isServerError = status >= 500;
  const expose = !isServerError && typeof error.publicMessage === "string";

  res
    .status(status)
    .type("application/problem+json")
    .json({
      type: "about:blank",
      title: expose ? error.publicMessage : "Internal Server Error",
      status,
      code: typeof error.code === "string" ? error.code : "internal_error",
      instance: req.id,
    });
}
