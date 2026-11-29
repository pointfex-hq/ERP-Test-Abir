const { getExpressApp } = require('../dist/app-bootstrap');

module.exports = async function handler(req, res) {
  const app = await getExpressApp();
  return app(req, res);
};
