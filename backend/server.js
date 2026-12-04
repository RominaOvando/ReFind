
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const pool = require("./db");

const app = express();

app.use(cors({
  origin: process.env.FRONTEND_URL ||
    "http://localhost:5173"
}));

app.use(express.json({ limit: "100kb" }));

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "ok",
      sistema: "ReFind",
      sprint: 4,
      base_datos: "conectada",
      ia: process.env.OLLAMA_MODEL ||
        "qwen3-vl:4b"
    });
  } catch (error) {

  console.error(
    "ERROR DE CONEXION CON SUPABASE:",
    error.code,
    error.message
  );

  res.status(500).json({
    status: "error",
    sistema: "ReFind",
    base_datos: "sin conexión"
  });

}
});

// Rutas anteriores
app.use("/api/auth", require("./routes/auth"));
app.use("/api/users", require("./routes/users"));
app.use("/api/objetos", require("./routes/objetos"));
app.use("/api/solicitudes", require("./routes/solicitudes"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/ia", require("./routes/ia"));
app.use("/api/imagenes", require("./routes/imagenes"));

// Nueva búsqueda general: no requiere
// seleccionar un objeto específico.
app.use("/api/busquedas", require("./routes/busquedas"));

app.use((error, req, res, next) => {
  console.error(error);

  if (error.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      mensaje: "La imagen no puede superar los 5 MB"
    });
  }

  res.status(400).json({
    mensaje: error.message ||
      "Error al procesar la solicitud"
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("================================");
  console.log("       REFIND - SPRINT FINAL");
  console.log("================================");
  console.log(`API: http://localhost:${PORT}/api`);
  console.log("Búsqueda automática: activada");
  console.log(
    `IA: ${process.env.OLLAMA_MODEL || "qwen3-vl:4b"}`
  );
});
