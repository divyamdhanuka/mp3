module.exports = function (router) {
  var homeRoute = router.route('/');
  homeRoute.get(function (_req, res) {
    res.json({ message: 'Llama.io API is alive', data: { up: true } });
  });
  return router;
};
