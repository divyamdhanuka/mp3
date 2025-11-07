function safeJson(str, fallback) {
  if (typeof str === 'undefined') return fallback;
  try {
    return JSON.parse(str);
  } catch (e) {
    const err = new Error('Invalid JSON in query parameter');
    err.type = 'query_parse';
    throw err;
  }
}

module.exports = function buildQuery(defaultLimit) {
  return function parseQuery(req, _res, next) {
    try {
      const q = req.query || {};

      const where = typeof q.where !== 'undefined' ? safeJson(q.where, {}) : {};
      const sort =
        typeof q.sort !== 'undefined' ? safeJson(q.sort, undefined) : undefined;

      const select =
        typeof q.select !== 'undefined'
          ? safeJson(q.select, undefined)
          : typeof q.filter !== 'undefined'
          ? safeJson(q.filter, undefined)
          : undefined;

      const skip =
        typeof q.skip !== 'undefined' && isFinite(+q.skip)
          ? +q.skip
          : undefined;
      const limit =
        typeof q.limit !== 'undefined'
          ? isFinite(+q.limit)
            ? +q.limit
            : undefined
          : defaultLimit;

      const count =
        typeof q.count !== 'undefined'
          ? String(q.count).toLowerCase() === 'true'
          : false;

      req.mq = { where, sort, select, skip, limit, count };
      next();
    } catch (err) {
      next(err);
    }
  };
};
