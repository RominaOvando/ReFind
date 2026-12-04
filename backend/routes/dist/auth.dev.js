"use strict";

var express = require("express");

var bcrypt = require("bcryptjs");

var jwt = require("jsonwebtoken");

var pool = require("../db");

var router = express.Router();
var CORREO_INSTITUCIONAL = /^[^\s@]+@universidad\.edu$/i; // REGISTRO

router.post("/register", function _callee(req, res) {
  var _req$body, nombre, correo, password, nombreLimpio, correoLimpio, hash, resultado;

  return regeneratorRuntime.async(function _callee$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          _context.prev = 0;
          _req$body = req.body, nombre = _req$body.nombre, correo = _req$body.correo, password = _req$body.password;

          if (!(typeof nombre !== "string" || typeof correo !== "string" || typeof password !== "string")) {
            _context.next = 4;
            break;
          }

          return _context.abrupt("return", res.status(400).json({
            mensaje: "Completa todos los campos"
          }));

        case 4:
          nombreLimpio = nombre.trim();
          correoLimpio = correo.trim().toLowerCase();

          if (!(nombreLimpio.length < 2 || nombreLimpio.length > 100)) {
            _context.next = 8;
            break;
          }

          return _context.abrupt("return", res.status(400).json({
            mensaje: "Nombre no válido"
          }));

        case 8:
          if (!(correoLimpio.length > 150 || !CORREO_INSTITUCIONAL.test(correoLimpio))) {
            _context.next = 10;
            break;
          }

          return _context.abrupt("return", res.status(400).json({
            mensaje: "Solo puedes registrarte con @universidad.edu"
          }));

        case 10:
          if (!(password.length < 8 || password.length > 72)) {
            _context.next = 12;
            break;
          }

          return _context.abrupt("return", res.status(400).json({
            mensaje: "La contraseña debe tener entre 8 y 72 caracteres"
          }));

        case 12:
          _context.next = 14;
          return regeneratorRuntime.awrap(bcrypt.hash(password, 12));

        case 14:
          hash = _context.sent;
          _context.next = 17;
          return regeneratorRuntime.awrap(pool.query("INSERT INTO usuarios\n       (nombre, correo, password_hash, rol)\n       VALUES ($1, $2, $3, 'estudiante')\n       RETURNING id_usuario, nombre, correo, rol", [nombreLimpio, correoLimpio, hash]));

        case 17:
          resultado = _context.sent;
          res.status(201).json({
            mensaje: "Cuenta registrada",
            usuario: resultado.rows[0]
          });
          _context.next = 27;
          break;

        case 21:
          _context.prev = 21;
          _context.t0 = _context["catch"](0);

          if (!(_context.t0.code === "23505")) {
            _context.next = 25;
            break;
          }

          return _context.abrupt("return", res.status(409).json({
            mensaje: "El correo ya está registrado"
          }));

        case 25:
          console.error(_context.t0);
          res.status(500).json({
            mensaje: "Error al registrar usuario"
          });

        case 27:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[0, 21]]);
}); // LOGIN

router.post("/login", function _callee2(req, res) {
  var _req$body2, correo, password, correoLimpio, r, usuario, correcto, token;

  return regeneratorRuntime.async(function _callee2$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          _context2.prev = 0;
          _req$body2 = req.body, correo = _req$body2.correo, password = _req$body2.password;

          if (!(typeof correo !== "string" || typeof password !== "string")) {
            _context2.next = 4;
            break;
          }

          return _context2.abrupt("return", res.status(400).json({
            mensaje: "Credenciales incorrectas"
          }));

        case 4:
          correoLimpio = correo.trim().toLowerCase(); // El acceso también utiliza cuentas
          // con dominio institucional.

          if (CORREO_INSTITUCIONAL.test(correoLimpio)) {
            _context2.next = 7;
            break;
          }

          return _context2.abrupt("return", res.status(401).json({
            mensaje: "Utiliza tu correo @universidad.edu"
          }));

        case 7:
          _context2.next = 9;
          return regeneratorRuntime.awrap(pool.query("SELECT * FROM usuarios WHERE correo = $1", [correoLimpio]));

        case 9:
          r = _context2.sent;

          if (r.rows.length) {
            _context2.next = 12;
            break;
          }

          return _context2.abrupt("return", res.status(401).json({
            mensaje: "Correo o contraseña incorrectos"
          }));

        case 12:
          usuario = r.rows[0];
          _context2.next = 15;
          return regeneratorRuntime.awrap(bcrypt.compare(password, usuario.password_hash));

        case 15:
          correcto = _context2.sent;

          if (correcto) {
            _context2.next = 18;
            break;
          }

          return _context2.abrupt("return", res.status(401).json({
            mensaje: "Correo o contraseña incorrectos"
          }));

        case 18:
          token = jwt.sign({
            id_usuario: usuario.id_usuario,
            correo: usuario.correo,
            rol: usuario.rol
          }, process.env.JWT_SECRET, {
            expiresIn: "8h"
          });
          res.json({
            token: token,
            usuario: {
              id_usuario: usuario.id_usuario,
              nombre: usuario.nombre,
              correo: usuario.correo,
              rol: usuario.rol
            }
          });
          _context2.next = 26;
          break;

        case 22:
          _context2.prev = 22;
          _context2.t0 = _context2["catch"](0);
          console.error(_context2.t0);
          res.status(500).json({
            mensaje: "Error de inicio de sesión"
          });

        case 26:
        case "end":
          return _context2.stop();
      }
    }
  }, null, null, [[0, 22]]);
});
router.post("/logout", function (req, res) {
  res.json({
    mensaje: "Cierra la sesión eliminando el token"
  });
});
module.exports = router;
//# sourceMappingURL=auth.dev.js.map
