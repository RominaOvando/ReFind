
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const pool = require("./db");

const app = express();

// ======================================
// CONFIGURACION CORS
// ======================================

const origenesPermitidos = [
  "http://localhost:5173",
  ...(process.env.FRONTEND_URL || "")
    .split(",")
    .map(url => url.trim().replace(/\/$/, ""))
    .filter(Boolean)
];

app.use(cors({
  origin: function (origin, callback) {

    // Permitir solicitudes sin origen, como herramientas
    if (!origin) {
      return callback(null, true);
    }

    const origen = origin.replace(/\/$/, "");

    if (origenesPermitidos.includes(origen)) {
      return callback(null, true);
    }

    console.error("Origen bloqueado por CORS:", origin);

    return callback(
      new Error("Origen no autorizado por CORS")
    );
  },

  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS"
  ],

  allowedHeaders: [
    "Content-Type",
    "Authorization"
  ],

  optionsSuccessStatus: 204
}));

// ======================================
// MIDDLEWARE
// ======================================

app.use(express.json({
  limit: "100kb"
}));

// ======================================
// COMPROBAR ESTADO DEL SISTEMA
// ======================================

app.get("/api/health", async (req, res) => {

  try {

    await pool.query("SELECT 1");

    res.json({
      status: "ok",
      sistema: "ReFind",
      sprint: 4,
      base_datos: "conectada",
      ia: process.env.OLLAMA_MODEL ||
        "qwen3-vl:4b-instruct"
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

// ======================================
// RUTAS DE REFIND
// ======================================

app.use("/api/auth", require("./routes/auth"));

app.use("/api/users", require("./routes/users"));

app.use("/api/objetos", require("./routes/objetos"));

app.use("/api/solicitudes", require("./routes/solicitudes"));

app.use("/api/admin", require("./routes/admin"));

app.use("/api/ia", require("./routes/ia"));

app.use("/api/imagenes", require("./routes/imagenes"));

app.use("/api/busquedas", require("./routes/busquedas"));

// ======================================
// RUTA NO ENCONTRADA
// ======================================

app.use((req, res) => {

  res.status(404).json({
    mensaje: "Ruta no encontrada"
  });

});

// ======================================
// MANEJO DE ERRORES
// ======================================

app.use((error, req, res, next) => {

  console.error(
    "ERROR DEL SERVIDOR:",
    error.message
  );

  if (error.code === "LIMIT_FILE_SIZE") {

    return res.status(413).json({
      mensaje: "La imagen no puede superar los 5 MB"
    });

  }

  if (error.message === "Origen no autorizado por CORS") {

    return res.status(403).json({
      mensaje: "Origen no autorizado"
    });

  }

  res.status(500).json({
    mensaje: "Error interno del servidor"
  });

});

// ======================================
// INICIAR SERVIDOR
// ======================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {

  console.log("================================");
  console.log("       REFIND - SPRINT FINAL");
  console.log("================================");

  console.log(`API: puerto ${PORT}`);

  console.log("Búsqueda automática: activada");

  console.log(
    `IA: ${process.env.OLLAMA_MODEL || "qwen3-vl:4b-instruct"}`
  );

  console.log(
    "Orígenes autorizados:",
    origenesPermitidos
  );

});
