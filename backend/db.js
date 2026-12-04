const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,

  ssl: process.env.DB_SSL === "true"
    ? { rejectUnauthorized: true }
    : false,

  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});

pool.on("connect", () => {
  console.log("PostgreSQL conectado correctamente");
});

pool.on("error", (error) => {
  console.error("Error de PostgreSQL:", error.message);
});

module.exports = pool;