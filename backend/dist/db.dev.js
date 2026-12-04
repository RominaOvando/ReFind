"use strict";

var _require = require("pg"),
    Pool = _require.Pool;

require("dotenv").config();

var pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: {
    rejectUnauthorized: false
  },
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});
pool.on("connect", function () {
  console.log("PostgreSQL conectado correctamente");
});
pool.on("error", function (error) {
  console.error("Error de PostgreSQL:", error.code, error.message);
});
module.exports = pool;
//# sourceMappingURL=db.dev.js.map
