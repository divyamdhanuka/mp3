var send = require('../utils/send');

module.exports = function (err, _req, res, _next) {
  // Handle duplicate key
  if (err && err.code === 11000) {
    return send.fail(res, 400, 'A user with that email already exists.');
  }

  // Mongoose validation
  if (err && err.name === 'ValidationError') {
    var msgs = [];
    for (var k in err.errors)
      if (err.errors.hasOwnProperty(k)) {
        msgs.push(err.errors[k].message);
      }
    return send.fail(res, 400, msgs.join('; '));
  }

  // Bad query JSON
  if (err && err.type === 'query_parse') {
    return send.fail(res, 400, 'Invalid query parameters.');
  }

  // Fallback
  console.error(err);
  return send.fail(res, 500, 'Server error.');
};
