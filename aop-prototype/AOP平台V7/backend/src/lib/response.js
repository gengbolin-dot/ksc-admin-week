/**
 * 统一成功响应：{ ok: true, data }
 */
export function ok(res, data, status = 200) {
  return res.status(status).json({ ok: true, data });
}

/**
 * 统一失败响应：{ ok: false, error: { code, message, details? } }
 */
export function fail(res, status, code, message, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return res.status(status).json({ ok: false, error });
}
