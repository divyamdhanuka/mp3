exports.ok = function (res, data, message) {
  return res.status(200).json({ message: message || 'OK', data: data });
};

exports.created = function (res, data, message) {
  return res.status(201).json({ message: message || 'Created', data: data });
};

exports.noContent = function (res, message) {
  return res.status(204).json({ message: message || 'No Content', data: null });
};

exports.fail = function (res, status, message, data) {
  return res.status(status).json({
    message: message,
    data: typeof data === 'undefined' ? null : data,
  });
};
