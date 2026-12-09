// Entrada serverless da Vercel: reaproveita o mesmo app Express do servidor
// normal (src/server.ts), compilado em dist/ pelo buildCommand do vercel.json.
// A Vercel chama o handler por requisicao; nao ha app.listen nem timers.
const { Container } = require("../dist/shared/container");
const { createApp } = require("../dist/interfaces/http/app");

module.exports = createApp(new Container());
