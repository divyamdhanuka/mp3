var express = require('express');
var router = express.Router();
var mongoose = require('mongoose');
var bodyParser = require('body-parser');
require('dotenv').config();

var app = express();
var port = process.env.PORT || 3000;

app.use(function (req, res, next) {
  res.header('Access-Control-Allow-Origin', '*');
  res.header(
    'Access-Control-Allow-Headers',
    'X-Requested-With, X-HTTP-Method-Override, Content-Type, Accept'
  );
  res.header('Access-Control-Allow-Methods', 'POST, GET, PUT, DELETE, OPTIONS');
  next();
});

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

if (!process.env.MONGODB_URI) {
  console.warn('Missing MONGODB_URI in .env');
}
mongoose.set('useCreateIndex', true);
mongoose
  .connect(process.env.MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(function () {
    console.log('MongoDB connected');
  })
  .catch(function (e) {
    console.error('MongoDB connection error', e);
    process.exit(1);
  });

require('./routes')(app, router);

app.use(require('./middleware/errorHandler'));

app.listen(port, function () {
  console.log('Server running on port ' + port);
});
