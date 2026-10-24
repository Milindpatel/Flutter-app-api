const mongoose = require('mongoose');
const config = require('./config');
const { createApp } = require('./app');

mongoose
  .connect(config.database)
  .then(() => {
    createApp(config).listen(config.port, () => console.log(`API listening on http://localhost:${config.port}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
