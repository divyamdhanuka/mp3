var express = require('express');
var router = express.Router();
var User = require('../models/user');
var Task = require('../models/task');
var parseQuery = require('../middleware/parseQuery');
var send = require('../utils/send');
var linking = require('./_linking');

router.get('/', parseQuery(), async function (req, res, next) {
  try {
    var q = req.mq;
    if (q.count) {
      var c = await User.countDocuments(q.where || {}).exec();
      return send.ok(res, c);
    }
    var query = User.find(q.where || {});
    if (q.sort) query = query.sort(q.sort);
    if (q.select) query = query.select(q.select);
    if (typeof q.skip !== 'undefined') query = query.skip(q.skip);
    if (typeof q.limit !== 'undefined') query = query.limit(q.limit);

    var data = await query.exec();
    return send.ok(res, data);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  express.urlencoded({ extended: true }),
  function (req, res, next) {
    (async function () {
      try {
        var body = req.body || {};
        if (!body.name || !body.email) {
          return send.fail(res, 400, 'Both name and email are required.');
        }
        var user = new User({
          name: body.name,
          email: body.email,
          pendingTasks: Array.isArray(body.pendingTasks)
            ? body.pendingTasks
            : [],
        });
        var saved = await user.save();

        // If pendingTasks provided, propagate to tasks
        await linking.syncUserPendingTasks(saved);

        return send.created(res, saved);
      } catch (err) {
        next(err);
      }
    })();
  }
);

router.get('/:id', parseQuery(), async function (req, res, next) {
  try {
    var sel = req.mq.select;
    var doc = await User.findById(req.params.id)
      .select(sel || undefined)
      .exec();
    if (!doc) return send.fail(res, 404, 'User not found.');
    return send.ok(res, doc);
  } catch (err) {
    next(err);
  }
});

router.put(
  '/:id',
  express.urlencoded({ extended: true }),
  function (req, res, next) {
    (async function () {
      try {
        var body = req.body || {};
        if (!body.name || !body.email) {
          return send.fail(res, 400, 'Both name and email are required.');
        }
        var existing = await User.findById(req.params.id).exec();
        if (!existing) return send.fail(res, 404, 'User not found.');

        // Unique email check
        var dup = await User.findOne({
          email: String(body.email).toLowerCase(),
          _id: { $ne: existing._id },
        }).exec();
        if (dup)
          return send.fail(res, 400, 'A user with that email already exists.');

        existing.name = body.name;
        existing.email = body.email;
        existing.pendingTasks = Array.isArray(body.pendingTasks)
          ? body.pendingTasks.map(String)
          : [];

        var saved = await existing.save();

        await linking.syncUserPendingTasks(saved);

        return send.ok(res, saved);
      } catch (err) {
        next(err);
      }
    })();
  }
);

router.delete('/:id', async function (req, res, next) {
  try {
    var user = await User.findById(req.params.id).exec();
    if (!user) return send.fail(res, 404, 'User not found.');

    // Unassign the users pending tasks
    await Task.updateMany(
      { assignedUser: String(user._id), completed: false },
      { $set: { assignedUser: '', assignedUserName: 'unassigned' } }
    ).exec();

    await user.deleteOne();
    return send.ok(res, null, 'User deleted.');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
