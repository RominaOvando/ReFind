"use strict";

var express = require("express");

var pool = require("../db");

var verificarToken = require("../middleware/auth");

var router = express.Router();
var DOMINIO = /^[^\s@]+@universidad\.edu$/i;
router.use(verificarToken); // CONSULTAR MI PERFIL

router.get("/me", function _callee(req, res) {
  var r;
  return regeneratorRuntime.async(function _callee$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          _context.prev = 0;
          _context.next = 3;
          return regeneratorRuntime.awrap(pool.query("SELECT id_usuario,nombre,correo,rol\n       FROM usuarios WHERE id_usuario=$1", [req.usuario.id_usuario]));

        case 3:
          r = _context.sent;

          if (r.rows.length) {
            _context.next = 6;
            break;
          }

          return _context.abrupt("return", res.status(401).json({
            mensaje: "Usuario no encontrado"
          }));

        case 6:
          res.json({
            usuario: r.rows[0]
          });
          _context.next = 13;
          break;

        case 9:
          _context.prev = 9;
          _context.t0 = _context["catch"](0);
          console.error(_context.t0);
          res.status(500).json({
            mensaje: "Error al cargar el perfil"
          });

        case 13:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[0, 9]]);
}); // EDITAR MI PERFIL

router.put("/me", function _callee2(req, res) {
  var _req$body, nombre, correo, r;

  return regeneratorRuntime.async(function _callee2$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          _context2.prev = 0;
          _req$body = req.body, nombre = _req$body.nombre, correo = _req$body.correo;

          if (!(typeof nombre !== "string" || nombre.trim().length < 2 || nombre.trim().length > 100 || typeof correo !== "string" || correo.length > 150 || !DOMINIO.test(correo.trim()))) {
            _context2.next = 4;
            break;
          }

          return _context2.abrupt("return", res.status(400).json({
            mensaje: "Nombre incorrecto o correo no institucional"
          }));

        case 4:
          _context2.next = 6;
          return regeneratorRuntime.awrap(pool.query("UPDATE usuarios\n       SET nombre=$1,correo=$2\n       WHERE id_usuario=$3\n       RETURNING id_usuario,nombre,correo,rol", [nombre.trim(), correo.trim().toLowerCase(), req.usuario.id_usuario]));

        case 6:
          r = _context2.sent;

          if (r.rows.length) {
            _context2.next = 9;
            break;
          }

          return _context2.abrupt("return", res.status(404).json({
            mensaje: "Usuario no encontrado"
          }));

        case 9:
          res.json({
            mensaje: "Perfil actualizado",
            usuario: r.rows[0]
          });
          _context2.next = 18;
          break;

        case 12:
          _context2.prev = 12;
          _context2.t0 = _context2["catch"](0);

          if (!(_context2.t0.code === "23505")) {
            _context2.next = 16;
            break;
          }

          return _context2.abrupt("return", res.status(409).json({
            mensaje: "El correo ya está registrado"
          }));

        case 16:
          console.error(_context2.t0);
          res.status(500).json({
            mensaje: "No se pudo actualizar el perfil"
          });

        case 18:
        case "end":
          return _context2.stop();
      }
    }
  }, null, null, [[0, 12]]);
});
module.exports = router;
//# sourceMappingURL=users.dev.js.map
