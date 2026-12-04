"use strict";

function _toConsumableArray(arr) { return _arrayWithoutHoles(arr) || _iterableToArray(arr) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance"); }

function _iterableToArray(iter) { if (Symbol.iterator in Object(iter) || Object.prototype.toString.call(iter) === "[object Arguments]") return Array.from(iter); }

function _arrayWithoutHoles(arr) { if (Array.isArray(arr)) { for (var i = 0, arr2 = new Array(arr.length); i < arr.length; i++) { arr2[i] = arr[i]; } return arr2; } }

require("dotenv").config();

var express = require("express");

var cors = require("cors");

var pool = require("./db");

var app = express(); // ======================================
// CONFIGURACION CORS
// ======================================

var origenesPermitidos = ["http://localhost:5173"].concat(_toConsumableArray((process.env.FRONTEND_URL || "").split(",").map(function (url) {
  return url.trim().replace(/\/$/, "");
}).filter(Boolean)));
app.use(cors({
  origin: function origin(_origin, callback) {
    // Permitir solicitudes sin origen, como herramientas
    if (!_origin) {
      return callback(null, true);
    }

    var origen = _origin.replace(/\/$/, "");

    if (origenesPermitidos.includes(origen)) {
      return callback(null, true);
    }

    console.error("Origen bloqueado por CORS:", _origin);
    return callback(new Error("Origen no autorizado por CORS"));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 204
})); // ======================================
// MIDDLEWARE
// ======================================

app.use(express.json({
  limit: "100kb"
})); // ======================================
// COMPROBAR ESTADO DEL SISTEMA
// ======================================

app.get("/api/health", function _callee(req, res) {
  return regeneratorRuntime.async(function _callee$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          _context.prev = 0;
          _context.next = 3;
          return regeneratorRuntime.awrap(pool.query("SELECT 1"));

        case 3:
          res.json({
            status: "ok",
            sistema: "ReFind",
            sprint: 4,
            base_datos: "conectada",
            ia: process.env.OLLAMA_MODEL || "qwen3-vl:4b-instruct"
          });
          _context.next = 10;
          break;

        case 6:
          _context.prev = 6;
          _context.t0 = _context["catch"](0);
          console.error("ERROR DE CONEXION CON SUPABASE:", _context.t0.code, _context.t0.message);
          res.status(500).json({
            status: "error",
            sistema: "ReFind",
            base_datos: "sin conexión"
          });

        case 10:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[0, 6]]);
}); // ======================================
// RUTAS DE REFIND
// ======================================

app.use("/api/auth", require("./routes/auth"));
app.use("/api/users", require("./routes/users"));
app.use("/api/objetos", require("./routes/objetos"));
app.use("/api/solicitudes", require("./routes/solicitudes"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/ia", require("./routes/ia"));
app.use("/api/imagenes", require("./routes/imagenes"));
app.use("/api/busquedas", require("./routes/busquedas")); // ======================================
// RUTA NO ENCONTRADA
// ======================================

app.use(function (req, res) {
  res.status(404).json({
    mensaje: "Ruta no encontrada"
  });
}); // ======================================
// MANEJO DE ERRORES
// ======================================

app.use(function (error, req, res, next) {
  console.error("ERROR DEL SERVIDOR:", error.message);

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
}); // ======================================
// INICIAR SERVIDOR
// ======================================

var PORT = process.env.PORT || 3000;
app.listen(PORT, function () {
  console.log("================================");
  console.log("       REFIND - SPRINT FINAL");
  console.log("================================");
  console.log("API: puerto ".concat(PORT));
  console.log("Búsqueda automática: activada");
  console.log("IA: ".concat(process.env.OLLAMA_MODEL || "qwen3-vl:4b-instruct"));
  console.log("Orígenes autorizados:", origenesPermitidos);
});
//# sourceMappingURL=server.dev.js.map
