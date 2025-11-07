var express = require('express');
var router = express.Router();
var Task = require('../models/task');
var User = require('../models/user');
var parseQuery = require('../middleware/parseQuery');
var send = require('../utils/send');
var linking = require('./_linking');

// Normalize assignment fields to spec
async function normalizeAssignment(payload) {
  var assignedUser = (payload.assignedUser || '').trim();
  var assignedUserName = 'unassigned';

  if (assignedUser) {
    var u = await User.findById(assignedUser).select('name').exec();
    if (!u) {
      var e = new Error('assignedUser does not refer to an existing user.');
      e.status = 400;
      throw e;
    }
    assignedUserName = u.name;
  } else {
    assignedUser = '';
  }
  return { assignedUser: assignedUser, assignedUserName: assignedUserName };
}

router.get('/', parseQuery(100), async function (req, res, next) {
  try {
    var q = req.mq;
    if (q.count) {
      var c = await Task.countDocuments(q.where || {}).exec();
      return send.ok(res, c);
    }
    var query = Task.find(q.where || {});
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
        if (!body.name || !body.deadline) {
          return send.fail(res, 400, 'Both name and deadline are required.');
        }

        var norm = await normalizeAssignment(body);
        var completed =
          String(body.completed).toLowerCase() === 'true' ||
          body.completed === true;

        var deadline = body.deadline;
        var deadlineDate = isFinite(+deadline)
          ? new Date(+deadline)
          : new Date(deadline);

        var task = new Task({
          name: body.name,
          description: body.description || '',
          deadline: deadlineDate,
          completed: completed,
          assignedUser: norm.assignedUser,
          assignedUserName: norm.assignedUserName,
        });

        var saved = await task.save();

        // If assigned and not completed add to pending
        if (saved.assignedUser && !saved.completed) {
          await User.updateOne(
            {
              _id: saved.assignedUser,
              pendingTasks: { $ne: String(saved._id) },
            },
            { $push: { pendingTasks: String(saved._id) } }
          ).exec();
        }

        return send.created(res, saved);
      } catch (err) {
        if (err && err.status) return send.fail(res, err.status, err.message);
        next(err);
      }
    })();
  }
);

router.get('/:id', parseQuery(), async function (req, res, next) {
  try {
    var sel = req.mq.select;
    var doc = await Task.findById(req.params.id)
      .select(sel || undefined)
      .exec();
    if (!doc) return send.fail(res, 404, 'Task not found.');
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
        var current = await Task.findById(req.params.id).exec();
        if (!current) return send.fail(res, 404, 'Task not found.');

        var body = req.body || {};
        if (!body.name || !body.deadline) {
          return send.fail(res, 400, 'Both name and deadline are required.');
        }

        var norm = await normalizeAssignment(body);
        var completed =
          String(body.completed).toLowerCase() === 'true' ||
          body.completed === true;

        var deadline = body.deadline;
        var deadlineDate = isFinite(+deadline)
          ? new Date(+deadline)
          : new Date(deadline);

        var nextState = {
          _id: current._id,
          name: body.name,
          description: body.description || '',
          deadline: deadlineDate,
          completed: completed,
          assignedUser: norm.assignedUser,
          assignedUserName: norm.assignedUserName,
          dateCreated: current.dateCreated,
        };

        await Task.updateOne({ _id: current._id }, nextState).exec();
        await linking.syncTaskSideEffects(current.toObject(), nextState);

        var saved = await Task.findById(current._id).exec();
        return send.ok(res, saved);
      } catch (err) {
        if (err && err.status) return send.fail(res, err.status, err.message);
        next(err);
      }
    })();
  }
);

router.delete('/:id', async function (req, res, next) {
  try {
    var task = await Task.findById(req.params.id).exec();
    if (!task) return send.fail(res, 404, 'Task not found.');

    if (task.assignedUser && !task.completed) {
      await User.updateOne(
        { _id: task.assignedUser },
        { $pull: { pendingTasks: String(task._id) } }
      ).exec();
    }

    await task.deleteOne();
    return send.ok(res, null, 'Task deleted.');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
