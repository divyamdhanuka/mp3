var User = require('../models/user');
var Task = require('../models/task');

function toId(x) {
  return String(x);
}

// Add task to users pendingTasks if not there
async function addPending(userId, taskId) {
  if (!userId) return;
  await User.updateOne(
    { _id: userId, pendingTasks: { $ne: toId(taskId) } },
    { $push: { pendingTasks: toId(taskId) } }
  ).exec();
}

// Remove task from users pendingTasks
async function removePending(userId, taskId) {
  if (!userId) return;
  await User.updateOne(
    { _id: userId },
    { $pull: { pendingTasks: toId(taskId) } }
  ).exec();
}

// When a task changes, keep lists consistent
async function syncTaskSideEffects(prevTask, nextTask) {
  var prevUser = prevTask && prevTask.assignedUser ? prevTask.assignedUser : '';
  var nextUser = nextTask.assignedUser ? nextTask.assignedUser : '';

  var assignmentChanged = prevUser !== nextUser;

  if (assignmentChanged && prevUser) {
    await removePending(prevUser, nextTask._id);
  }

  // Add to new user if assigned and not completed
  if (assignmentChanged && nextUser && !nextTask.completed) {
    await addPending(nextUser, nextTask._id);
  }

  // Completion toggles
  var becameCompleted =
    (!prevTask || !prevTask.completed) && nextTask.completed;
  var becamePending = prevTask && prevTask.completed && !nextTask.completed;

  if (nextUser && becameCompleted) {
    await removePending(nextUser, nextTask._id);
  }
  if (nextUser && becamePending) {
    await addPending(nextUser, nextTask._id);
  }
}

// When user PUTS pendingTasks, reflect that onto task side
async function syncUserPendingTasks(userDoc) {
  var uid = toId(userDoc._id);
  var desired = {};
  (userDoc.pendingTasks || []).forEach(function (id) {
    desired[toId(id)] = true;
  });

  var current = await Task.find({ assignedUser: uid, completed: false })
    .select('_id')
    .exec();
  var currentSet = {};
  current.forEach(function (t) {
    currentSet[toId(t._id)] = true;
  });

  var toAdd = [];
  var toRemove = [];

  Object.keys(desired).forEach(function (id) {
    if (!currentSet[id]) toAdd.push(id);
  });
  Object.keys(currentSet).forEach(function (id) {
    if (!desired[id]) toRemove.push(id);
  });

  if (toAdd.length) {
    await Task.updateMany(
      { _id: { $in: toAdd } },
      {
        $set: {
          assignedUser: uid,
          assignedUserName: userDoc.name,
          completed: false,
        },
      }
    ).exec();
  }

  if (toRemove.length) {
    await Task.updateMany(
      { _id: { $in: toRemove } },
      { $set: { assignedUser: '', assignedUserName: 'unassigned' } }
    ).exec();
  }
}

module.exports = {
  addPending,
  removePending,
  syncTaskSideEffects,
  syncUserPendingTasks,
};
