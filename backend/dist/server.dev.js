"use strict";

require("dotenv").config();

var express = require("express");

var cors = require("cors");

var pool = require("./db");

var app = express();
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173"
}));
app.use(express.json({
  limit: "100kb"
}));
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
            ia: process.env.OLLAMA_MODEL || "qwen3-vl:4b"
          });
          _context.next = 9;
          break;

        case 6:
          _context.prev = 6;
          _context.t0 = _context["catch"](0);
          res.status(500).json({
            status: "error",
            base_datos: "sin conexión"
          });

        case 9:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[0, 6]]);
}); // Rutas anteriores

app.use("/api/auth", require("./routes/auth"));
app.use("/api/users", require("./routes/users"));
app.use("/api/objetos", require("./routes/objetos"));
app.use("/api/solicitudes", require("./routes/solicitudes"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/ia", require("./routes/ia"));
app.use("/api/imagenes", require("./routes/imagenes")); // Nueva búsqueda general: no requiere
// seleccionar un objeto específico.

app.use("/api/busquedas", require("./routes/busquedas"));
app.use(function (error, req, res, next) {
  console.error(error);

  if (error.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      mensaje: "La imagen no puede superar los 5 MB"
    });
  }

  res.status(400).json({
    mensaje: error.message || "Error al procesar la solicitud"
  });
});
var PORT = process.env.PORT || 3000;
app.listen(PORT, function () {
  console.log("================================");
  console.log("       REFIND - SPRINT FINAL");
  console.log("================================");
  console.log("API: http://localhost:".concat(PORT, "/api"));
  console.log("Búsqueda automática: activada");
  console.log("IA: ".concat(process.env.OLLAMA_MODEL || "qwen3-vl:4b"));
});
//# sourceMappingURL=server.dev.js.map
