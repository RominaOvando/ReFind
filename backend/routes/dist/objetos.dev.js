"use strict";

function _toConsumableArray(arr) { return _arrayWithoutHoles(arr) || _iterableToArray(arr) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance"); }

function _iterableToArray(iter) { if (Symbol.iterator in Object(iter) || Object.prototype.toString.call(iter) === "[object Arguments]") return Array.from(iter); }

function _arrayWithoutHoles(arr) { if (Array.isArray(arr)) { for (var i = 0, arr2 = new Array(arr.length); i < arr.length; i++) { arr2[i] = arr[i]; } return arr2; } }

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

var express = require("express");

var pool = require("../db");

var verificarToken = require("../middleware/auth");

var _require = require("../services/permisos"),
    identificarUsuario = _require.identificarUsuario,
    soloAdmin = _require.soloAdmin;

var _require2 = require("../services/archivos"),
    upload = _require2.upload,
    guardarImagen = _require2.guardarImagen,
    eliminarImagen = _require2.eliminarImagen;

var router = express.Router();
var CATEGORIAS = ["Electrónica", "Documentos", "Accesorios", "Ropa", "Libros", "Llaves", "Otros"]; // Validamos datos del administrador.

function validar(body) {
  var titulo = body.titulo,
      categoria = body.categoria,
      descripcion = body.descripcion,
      marca = body.marca,
      color = body.color,
      tipo_conexion = body.tipo_conexion,
      caracteristicas_privadas = body.caracteristicas_privadas,
      lugar = body.lugar,
      fecha_evento = body.fecha_evento;
  if (typeof titulo !== "string" || titulo.trim().length < 3 || titulo.length > 120) return "Nombre genérico incorrecto";

  if (!CATEGORIAS.includes(categoria)) {
    return "Categoría incorrecta";
  }

  for (var _i = 0, _arr = [["Descripción", descripcion, 2000], ["Características", caracteristicas_privadas, 2000], ["Lugar", lugar, 150]]; _i < _arr.length; _i++) {
    var _arr$_i = _slicedToArray(_arr[_i], 3),
        nombre = _arr$_i[0],
        valor = _arr$_i[1],
        max = _arr$_i[2];

    if (typeof valor !== "string" || valor.trim().length < 3 || valor.length > max) return "".concat(nombre, " incorrecto");
  }

  for (var _i2 = 0, _arr2 = [marca, color, tipo_conexion]; _i2 < _arr2.length; _i2++) {
    var _valor = _arr2[_i2];
    if (typeof _valor !== "string" || _valor.length > 100) return "Campos privados incorrectos";
  }

  if (typeof fecha_evento !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha_evento)) return "Fecha incorrecta";
  var fecha = new Date(fecha_evento + "T00:00:00Z");
  if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== fecha_evento || fecha_evento > new Date().toISOString().slice(0, 10)) return "Fecha incorrecta";
  return null;
}

function valores(body) {
  return [body.titulo.trim(), body.categoria, body.descripcion.trim(), body.marca.trim(), body.color.trim(), body.tipo_conexion.trim(), body.caracteristicas_privadas.trim(), body.lugar.trim(), body.fecha_evento];
}

router.use(verificarToken, identificarUsuario); // =====================================
// CATÁLOGO
// =====================================

router.get("/", function _callee(req, res) {
  var busqueda, categoria, r;
  return regeneratorRuntime.async(function _callee$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          _context.prev = 0;
          busqueda = String(req.query.busqueda || "");
          categoria = String(req.query.categoria || "");

          if (!(busqueda.length > 120)) {
            _context.next = 5;
            break;
          }

          return _context.abrupt("return", res.status(400).json({
            mensaje: "Búsqueda demasiado larga"
          }));

        case 5:
          if (!(categoria && !CATEGORIAS.includes(categoria))) {
            _context.next = 7;
            break;
          }

          return _context.abrupt("return", res.status(400).json({
            mensaje: "Categoría no válida"
          }));

        case 7:
          _context.next = 9;
          return regeneratorRuntime.awrap(pool.query(req.rolActual === "administrador" ? "\n          SELECT\n            id_objeto, titulo, categoria,\n            descripcion, marca, color,\n            tipo_conexion, caracteristicas_privadas,\n            lugar, fecha_evento, estado,\n            fecha_publicacion,\n            (imagen_privada IS NOT NULL) AS tiene_imagen\n          FROM objetos\n          WHERE tipo = 'encontrado'\n            AND ($1 = '' OR titulo ILIKE '%' || $1 || '%')\n            AND ($2 = '' OR categoria = $2)\n          ORDER BY fecha_publicacion DESC\n          LIMIT 100\n        " : "\n          SELECT\n            id_objeto, titulo, categoria, estado\n          FROM objetos\n          WHERE tipo = 'encontrado'\n            AND estado = 'activo'\n            AND ($1 = '' OR titulo ILIKE '%' || $1 || '%')\n            AND ($2 = '' OR categoria = $2)\n          ORDER BY fecha_publicacion DESC\n          LIMIT 100\n        ", [busqueda, categoria]));

        case 9:
          r = _context.sent;
          res.json({
            objetos: r.rows
          });
          _context.next = 17;
          break;

        case 13:
          _context.prev = 13;
          _context.t0 = _context["catch"](0);
          console.error(_context.t0);
          res.status(500).json({
            mensaje: "Error al consultar objetos"
          });

        case 17:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[0, 13]]);
}); // =====================================
// CREAR OBJETO
// =====================================

router.post("/", soloAdmin, upload.single("imagen"), function _callee2(req, res) {
  var nuevaImagen, error, params, r;
  return regeneratorRuntime.async(function _callee2$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          nuevaImagen = null;
          _context2.prev = 1;
          error = validar(req.body);

          if (!error) {
            _context2.next = 5;
            break;
          }

          return _context2.abrupt("return", res.status(400).json({
            mensaje: error
          }));

        case 5:
          if (!req.file) {
            _context2.next = 9;
            break;
          }

          _context2.next = 8;
          return regeneratorRuntime.awrap(guardarImagen(req.file.buffer));

        case 8:
          nuevaImagen = _context2.sent;

        case 9:
          params = [req.usuario.id_usuario].concat(_toConsumableArray(valores(req.body)), [nuevaImagen]);
          _context2.next = 12;
          return regeneratorRuntime.awrap(pool.query("\n        INSERT INTO objetos (\n          id_usuario, titulo, categoria,\n          descripcion, marca, color,\n          tipo_conexion, caracteristicas_privadas,\n          lugar, fecha_evento, imagen_privada,\n          tipo, estado\n        )\n        VALUES (\n          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,\n          'encontrado','activo'\n        )\n        RETURNING id_objeto\n        ", params));

        case 12:
          r = _context2.sent;
          res.status(201).json({
            mensaje: "Objeto registrado",
            objeto: r.rows[0]
          });
          _context2.next = 23;
          break;

        case 16:
          _context2.prev = 16;
          _context2.t0 = _context2["catch"](1);

          if (!nuevaImagen) {
            _context2.next = 21;
            break;
          }

          _context2.next = 21;
          return regeneratorRuntime.awrap(eliminarImagen(nuevaImagen));

        case 21:
          console.error(_context2.t0);
          res.status(500).json({
            mensaje: "No se pudo registrar el objeto"
          });

        case 23:
        case "end":
          return _context2.stop();
      }
    }
  }, null, null, [[1, 16]]);
}); // =====================================
// EDITAR OBJETO DESPUÉS DE PUBLICARLO
// =====================================

router.put("/:id", soloAdmin, upload.single("imagen"), function _callee3(req, res) {
  var id, errorValidacion, nuevaImagen, anterior, actual, r;
  return regeneratorRuntime.async(function _callee3$(_context3) {
    while (1) {
      switch (_context3.prev = _context3.next) {
        case 0:
          id = Number(req.params.id);

          if (!(!Number.isSafeInteger(id) || id <= 0)) {
            _context3.next = 3;
            break;
          }

          return _context3.abrupt("return", res.status(400).json({
            mensaje: "ID no válido"
          }));

        case 3:
          errorValidacion = validar(req.body);

          if (!errorValidacion) {
            _context3.next = 6;
            break;
          }

          return _context3.abrupt("return", res.status(400).json({
            mensaje: errorValidacion
          }));

        case 6:
          nuevaImagen = null;
          anterior = null;
          _context3.prev = 8;
          _context3.next = 11;
          return regeneratorRuntime.awrap(pool.query("SELECT imagen_privada\n         FROM objetos WHERE id_objeto=$1", [id]));

        case 11:
          actual = _context3.sent;

          if (actual.rows.length) {
            _context3.next = 14;
            break;
          }

          return _context3.abrupt("return", res.status(404).json({
            mensaje: "Objeto no encontrado"
          }));

        case 14:
          anterior = actual.rows[0].imagen_privada;

          if (!req.file) {
            _context3.next = 19;
            break;
          }

          _context3.next = 18;
          return regeneratorRuntime.awrap(guardarImagen(req.file.buffer));

        case 18:
          nuevaImagen = _context3.sent;

        case 19:
          _context3.next = 21;
          return regeneratorRuntime.awrap(pool.query("\n        UPDATE objetos SET\n          titulo=$1,\n          categoria=$2,\n          descripcion=$3,\n          marca=$4,\n          color=$5,\n          tipo_conexion=$6,\n          caracteristicas_privadas=$7,\n          lugar=$8,\n          fecha_evento=$9,\n          imagen_privada=COALESCE($10,imagen_privada),\n          fecha_actualizacion=NOW()\n        WHERE id_objeto=$11\n        RETURNING id_objeto\n        ", [].concat(_toConsumableArray(valores(req.body)), [nuevaImagen, id])));

        case 21:
          r = _context3.sent;

          if (!(nuevaImagen && anterior)) {
            _context3.next = 25;
            break;
          }

          _context3.next = 25;
          return regeneratorRuntime.awrap(eliminarImagen(anterior));

        case 25:
          res.json({
            mensaje: "Objeto actualizado",
            objeto: r.rows[0]
          });
          _context3.next = 35;
          break;

        case 28:
          _context3.prev = 28;
          _context3.t0 = _context3["catch"](8);

          if (!nuevaImagen) {
            _context3.next = 33;
            break;
          }

          _context3.next = 33;
          return regeneratorRuntime.awrap(eliminarImagen(nuevaImagen));

        case 33:
          console.error(_context3.t0);
          res.status(500).json({
            mensaje: "Error al editar objeto"
          });

        case 35:
        case "end":
          return _context3.stop();
      }
    }
  }, null, null, [[8, 28]]);
}); // =====================================
// ELIMINAR OBJETO
// =====================================

router["delete"]("/:id", soloAdmin, function _callee4(req, res) {
  var id, referencias, r;
  return regeneratorRuntime.async(function _callee4$(_context4) {
    while (1) {
      switch (_context4.prev = _context4.next) {
        case 0:
          id = Number(req.params.id);

          if (!(!Number.isSafeInteger(id) || id <= 0)) {
            _context4.next = 3;
            break;
          }

          return _context4.abrupt("return", res.status(400).json({
            mensaje: "ID incorrecto"
          }));

        case 3:
          _context4.prev = 3;
          _context4.next = 6;
          return regeneratorRuntime.awrap(pool.query("SELECT COUNT(*)::int AS total\n       FROM solicitudes WHERE id_objeto=$1", [id]));

        case 6:
          referencias = _context4.sent;

          if (!(referencias.rows[0].total > 0)) {
            _context4.next = 9;
            break;
          }

          return _context4.abrupt("return", res.status(409).json({
            mensaje: "Este objeto tiene solicitudes. " + "Conserva su historial."
          }));

        case 9:
          _context4.next = 11;
          return regeneratorRuntime.awrap(pool.query("DELETE FROM objetos\n       WHERE id_objeto=$1\n       RETURNING imagen_privada", [id]));

        case 11:
          r = _context4.sent;

          if (r.rows.length) {
            _context4.next = 14;
            break;
          }

          return _context4.abrupt("return", res.status(404).json({
            mensaje: "Objeto no encontrado"
          }));

        case 14:
          if (!r.rows[0].imagen_privada) {
            _context4.next = 17;
            break;
          }

          _context4.next = 17;
          return regeneratorRuntime.awrap(eliminarImagen(r.rows[0].imagen_privada));

        case 17:
          res.json({
            mensaje: "Objeto eliminado"
          });
          _context4.next = 24;
          break;

        case 20:
          _context4.prev = 20;
          _context4.t0 = _context4["catch"](3);
          console.error(_context4.t0);
          res.status(500).json({
            mensaje: "Error al eliminar objeto"
          });

        case 24:
        case "end":
          return _context4.stop();
      }
    }
  }, null, null, [[3, 20]]);
});
module.exports = router;
//# sourceMappingURL=objetos.dev.js.map
