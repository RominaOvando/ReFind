"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

var express = require("express");

var pool = require("../db");

var verificarToken = require("../middleware/auth");

var _require = require("../services/permisos"),
    identificarUsuario = _require.identificarUsuario,
    soloAdmin = _require.soloAdmin,
    soloEstudiante = _require.soloEstudiante;

var _require2 = require("../services/archivos"),
    upload = _require2.upload,
    guardarImagen = _require2.guardarImagen,
    leerImagen = _require2.leerImagen,
    eliminarImagen = _require2.eliminarImagen;

var _require3 = require("../services/ia"),
    compararObjetos = _require3.compararObjetos;

var router = express.Router();
router.use(verificarToken, identificarUsuario); // Comprueba una fecha YYYY-MM-DD.

function fechaValida(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  var d = new Date(valor + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor && valor <= new Date().toISOString().slice(0, 10);
} // Valida la descripción del estudiante.


function validarSolicitud(b) {
  var id = Number(b.id_objeto);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return "Selecciona un objeto válido";
  }

  var campos = [[b.marca_declarada, 100], [b.color_declarado, 100], [b.tipo_conexion_declarado, 100], [b.lugar_perdida, 150]];

  if (campos.some(function (_ref) {
    var _ref2 = _slicedToArray(_ref, 2),
        v = _ref2[0],
        max = _ref2[1];

    return typeof v !== "string" || v.length > max;
  })) {
    return "Hay campos con datos incorrectos";
  }

  if (typeof b.descripcion_propiedad !== "string" || b.descripcion_propiedad.trim().length < 15 || b.descripcion_propiedad.length > 2000) {
    return "Escribe una descripción de al menos 15 caracteres";
  }

  if (!fechaValida(b.fecha_perdida)) {
    return "Selecciona una fecha de pérdida válida";
  }

  return null;
} // ============================================
// REGISTRAR DESCRIPCIÓN DEL ESTUDIANTE
// ============================================


router.post("/", soloEstudiante, upload.single("imagen"), function _callee(req, res) {
  var imagenNueva, solicitudGuardada, error, idObjeto, rObjeto, objeto, solicitud, insert, id, avisoIA, imagenAdmin, imagenAlumno, resultado, estado;
  return regeneratorRuntime.async(function _callee$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          imagenNueva = null;
          solicitudGuardada = false;
          _context.prev = 2;
          error = validarSolicitud(req.body);

          if (!error) {
            _context.next = 6;
            break;
          }

          return _context.abrupt("return", res.status(400).json({
            mensaje: error
          }));

        case 6:
          idObjeto = Number(req.body.id_objeto);
          _context.next = 9;
          return regeneratorRuntime.awrap(pool.query("\n        SELECT *\n        FROM objetos\n        WHERE id_objeto=$1\n          AND tipo='encontrado'\n          AND estado='activo'\n        ", [idObjeto]));

        case 9:
          rObjeto = _context.sent;

          if (rObjeto.rows.length) {
            _context.next = 12;
            break;
          }

          return _context.abrupt("return", res.status(404).json({
            mensaje: "Objeto no disponible"
          }));

        case 12:
          objeto = rObjeto.rows[0];
          solicitud = {
            marca_declarada: req.body.marca_declarada.trim(),
            color_declarado: req.body.color_declarado.trim(),
            tipo_conexion_declarado: req.body.tipo_conexion_declarado.trim(),
            descripcion_propiedad: req.body.descripcion_propiedad.trim(),
            lugar_perdida: req.body.lugar_perdida.trim(),
            fecha_perdida: req.body.fecha_perdida
          };

          if (!req.file) {
            _context.next = 18;
            break;
          }

          _context.next = 17;
          return regeneratorRuntime.awrap(guardarImagen(req.file.buffer));

        case 17:
          imagenNueva = _context.sent;

        case 18:
          _context.next = 20;
          return regeneratorRuntime.awrap(pool.query("\n        INSERT INTO solicitudes (\n          id_objeto,\n          id_usuario,\n          marca_declarada,\n          color_declarado,\n          tipo_conexion_declarado,\n          lugar_perdida,\n          fecha_perdida,\n          descripcion_propiedad,\n          imagen_estudiante,\n          estado,\n          estado_verificacion\n        )\n        VALUES (\n          $1,$2,$3,$4,$5,$6,$7,$8,$9,\n          'pendiente','pendiente'\n        )\n        ON CONFLICT (id_objeto,id_usuario)\n        DO NOTHING\n        RETURNING id_solicitud\n        ", [idObjeto, req.usuario.id_usuario, solicitud.marca_declarada, solicitud.color_declarado, solicitud.tipo_conexion_declarado, solicitud.lugar_perdida, solicitud.fecha_perdida, solicitud.descripcion_propiedad, imagenNueva]));

        case 20:
          insert = _context.sent;

          if (insert.rows.length) {
            _context.next = 26;
            break;
          }

          if (!imagenNueva) {
            _context.next = 25;
            break;
          }

          _context.next = 25;
          return regeneratorRuntime.awrap(eliminarImagen(imagenNueva));

        case 25:
          return _context.abrupt("return", res.status(409).json({
            mensaje: "Ya registraste una descripción " + "para este objeto"
          }));

        case 26:
          solicitudGuardada = true;
          id = insert.rows[0].id_solicitud;
          avisoIA = null; // Una vez registrado, comparamos
          // los datos de las dos personas.

          _context.prev = 29;

          if (!objeto.imagen_privada) {
            _context.next = 36;
            break;
          }

          _context.next = 33;
          return regeneratorRuntime.awrap(leerImagen(objeto.imagen_privada));

        case 33:
          _context.t0 = _context.sent;
          _context.next = 37;
          break;

        case 36:
          _context.t0 = null;

        case 37:
          imagenAdmin = _context.t0;

          if (!imagenNueva) {
            _context.next = 44;
            break;
          }

          _context.next = 41;
          return regeneratorRuntime.awrap(leerImagen(imagenNueva));

        case 41:
          _context.t1 = _context.sent;
          _context.next = 45;
          break;

        case 44:
          _context.t1 = null;

        case 45:
          imagenAlumno = _context.t1;
          _context.next = 48;
          return regeneratorRuntime.awrap(compararObjetos({
            objeto: objeto,
            solicitud: solicitud,
            imagenObjeto: imagenAdmin,
            imagenEstudiante: imagenAlumno
          }));

        case 48:
          resultado = _context.sent;
          estado = ["alta", "media"].includes(resultado.nivel) ? "posible_coincidencia" : "sin_coincidencia";
          _context.next = 52;
          return regeneratorRuntime.awrap(pool.query("\n          UPDATE solicitudes\n          SET resultado_ia=$1,\n              estado_verificacion=$2\n          WHERE id_solicitud=$3\n          ", [JSON.stringify(resultado), estado, id]));

        case 52:
          _context.next = 58;
          break;

        case 54:
          _context.prev = 54;
          _context.t2 = _context["catch"](29);
          console.error("No se pudo comparar con IA:", _context.t2);
          avisoIA = "La descripción se registró. " + "Administración podrá realizar " + "la comparación posteriormente.";

        case 58:
          res.status(201).json({
            mensaje: "Descripción registrada correctamente",
            id_solicitud: id,
            aviso_ia: avisoIA
          });
          _context.next = 68;
          break;

        case 61:
          _context.prev = 61;
          _context.t3 = _context["catch"](2);

          if (!(imagenNueva && !solicitudGuardada)) {
            _context.next = 66;
            break;
          }

          _context.next = 66;
          return regeneratorRuntime.awrap(eliminarImagen(imagenNueva));

        case 66:
          console.error(_context.t3);
          res.status(500).json({
            mensaje: "No se pudo registrar la descripción"
          });

        case 68:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[2, 61], [29, 54]]);
}); // ============================================
// HISTORIAL PRIVADO DEL ESTUDIANTE
// ============================================

router.get("/mis-solicitudes", soloEstudiante, function _callee2(req, res) {
  var r;
  return regeneratorRuntime.async(function _callee2$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          _context2.prev = 0;
          _context2.next = 3;
          return regeneratorRuntime.awrap(pool.query("\n        SELECT\n          s.id_solicitud,\n          s.id_objeto,\n          s.marca_declarada,\n          s.color_declarado,\n          s.tipo_conexion_declarado,\n          s.lugar_perdida,\n          s.fecha_perdida,\n          s.descripcion_propiedad,\n          s.estado_verificacion,\n          s.entrevista_fecha,\n          s.fecha_entrega,\n          s.fecha_solicitud,\n          (s.imagen_estudiante IS NOT NULL)\n            AS tiene_imagen,\n          o.titulo AS objeto_titulo,\n          o.categoria\n        FROM solicitudes s\n        JOIN objetos o\n          ON o.id_objeto=s.id_objeto\n        WHERE s.id_usuario=$1\n        ORDER BY s.fecha_solicitud DESC\n        ", [req.usuario.id_usuario]));

        case 3:
          r = _context2.sent;
          // El estudiante no recibe el informe IA
          // ni los datos privados del administrador.
          res.json({
            solicitudes: r.rows
          });
          _context2.next = 11;
          break;

        case 7:
          _context2.prev = 7;
          _context2.t0 = _context2["catch"](0);
          console.error(_context2.t0);
          res.status(500).json({
            mensaje: "Error al consultar solicitudes"
          });

        case 11:
        case "end":
          return _context2.stop();
      }
    }
  }, null, null, [[0, 7]]);
}); // ============================================
// SOLICITUDES PARA EL ADMINISTRADOR
// ============================================

router.get("/", soloAdmin, function _callee3(req, res) {
  var r;
  return regeneratorRuntime.async(function _callee3$(_context3) {
    while (1) {
      switch (_context3.prev = _context3.next) {
        case 0:
          _context3.prev = 0;
          _context3.next = 3;
          return regeneratorRuntime.awrap(pool.query("\n        SELECT\n          s.*,\n          o.titulo AS objeto_titulo,\n          o.categoria,\n          u.nombre AS estudiante_nombre,\n          u.correo AS estudiante_correo,\n          (s.imagen_estudiante IS NOT NULL)\n            AS tiene_imagen\n        FROM solicitudes s\n        JOIN objetos o\n          ON s.id_objeto=o.id_objeto\n        JOIN usuarios u\n          ON s.id_usuario=u.id_usuario\n        ORDER BY s.fecha_solicitud DESC\n        "));

        case 3:
          r = _context3.sent;
          res.json({
            solicitudes: r.rows
          });
          _context3.next = 11;
          break;

        case 7:
          _context3.prev = 7;
          _context3.t0 = _context3["catch"](0);
          console.error(_context3.t0);
          res.status(500).json({
            mensaje: "Error al consultar solicitudes"
          });

        case 11:
        case "end":
          return _context3.stop();
      }
    }
  }, null, null, [[0, 7]]);
}); // ============================================
// COMPARAR NUEVAMENTE CON IA
// ============================================

router.post("/:id/comparar", soloAdmin, function _callee4(req, res) {
  var id, r, fila, estadosComparables, imagenObjeto, imagenEstudiante, resultado, estado, actualizado;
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
            mensaje: "ID de solicitud incorrecto"
          }));

        case 3:
          _context4.prev = 3;
          _context4.next = 6;
          return regeneratorRuntime.awrap(pool.query("\n        SELECT\n          s.*,\n          o.titulo,\n          o.categoria,\n          o.marca,\n          o.color,\n          o.tipo_conexion,\n          o.descripcion,\n          o.caracteristicas_privadas,\n          o.lugar,\n          o.fecha_evento,\n          o.imagen_privada\n        FROM solicitudes s\n        JOIN objetos o\n          ON s.id_objeto=o.id_objeto\n        WHERE s.id_solicitud=$1\n        ", [id]));

        case 6:
          r = _context4.sent;

          if (r.rows.length) {
            _context4.next = 9;
            break;
          }

          return _context4.abrupt("return", res.status(404).json({
            mensaje: "Solicitud no encontrada"
          }));

        case 9:
          fila = r.rows[0];
          estadosComparables = ["pendiente", "posible_coincidencia", "sin_coincidencia"];

          if (estadosComparables.includes(fila.estado_verificacion)) {
            _context4.next = 13;
            break;
          }

          return _context4.abrupt("return", res.status(409).json({
            mensaje: "Esta solicitud ya está en proceso " + "de entrevista o ha sido cerrada"
          }));

        case 13:
          if (!fila.imagen_privada) {
            _context4.next = 19;
            break;
          }

          _context4.next = 16;
          return regeneratorRuntime.awrap(leerImagen(fila.imagen_privada));

        case 16:
          _context4.t0 = _context4.sent;
          _context4.next = 20;
          break;

        case 19:
          _context4.t0 = null;

        case 20:
          imagenObjeto = _context4.t0;

          if (!fila.imagen_estudiante) {
            _context4.next = 27;
            break;
          }

          _context4.next = 24;
          return regeneratorRuntime.awrap(leerImagen(fila.imagen_estudiante));

        case 24:
          _context4.t1 = _context4.sent;
          _context4.next = 28;
          break;

        case 27:
          _context4.t1 = null;

        case 28:
          imagenEstudiante = _context4.t1;
          _context4.next = 31;
          return regeneratorRuntime.awrap(compararObjetos({
            objeto: fila,
            solicitud: fila,
            imagenObjeto: imagenObjeto,
            imagenEstudiante: imagenEstudiante
          }));

        case 31:
          resultado = _context4.sent;
          estado = ["alta", "media"].includes(resultado.nivel) ? "posible_coincidencia" : "sin_coincidencia"; // Solo actualizamos si el caso no pasó
          // a entrevista mientras respondía la IA.

          _context4.next = 35;
          return regeneratorRuntime.awrap(pool.query("\n        UPDATE solicitudes\n        SET resultado_ia=$1,\n            estado_verificacion=$2\n        WHERE id_solicitud=$3\n          AND estado_verificacion IN (\n            'pendiente',\n            'posible_coincidencia',\n            'sin_coincidencia'\n          )\n        RETURNING id_solicitud\n        ", [JSON.stringify(resultado), estado, id]));

        case 35:
          actualizado = _context4.sent;

          if (actualizado.rows.length) {
            _context4.next = 38;
            break;
          }

          return _context4.abrupt("return", res.status(409).json({
            mensaje: "El estado cambió durante la comparación"
          }));

        case 38:
          res.json({
            mensaje: "Comparación completada",
            resultado: resultado
          });
          _context4.next = 45;
          break;

        case 41:
          _context4.prev = 41;
          _context4.t2 = _context4["catch"](3);
          console.error(_context4.t2);
          res.status(503).json({
            mensaje: "No se pudo realizar la comparación con IA"
          });

        case 45:
        case "end":
          return _context4.stop();
      }
    }
  }, null, null, [[3, 41]]);
}); // ============================================
// CONFIRMAR VISITA / DEVOLVER / NO DEVOLVER
// ============================================

router.patch("/:id/verificar", soloAdmin, function _callee5(req, res) {
  var id, _ref3, accion, entrevista_fecha, observacion, fechaVisita, client, r, caso, estadosAntesVisita, puedeAgendar, puedeDecidir, mensajes;

  return regeneratorRuntime.async(function _callee5$(_context5) {
    while (1) {
      switch (_context5.prev = _context5.next) {
        case 0:
          id = Number(req.params.id);
          _ref3 = req.body || {}, accion = _ref3.accion, entrevista_fecha = _ref3.entrevista_fecha, observacion = _ref3.observacion;

          if (!(!Number.isSafeInteger(id) || id <= 0 || !["entrevista", "entregado", "rechazado"].includes(accion) || typeof observacion !== "string" || observacion.length > 2000)) {
            _context5.next = 4;
            break;
          }

          return _context5.abrupt("return", res.status(400).json({
            mensaje: "Datos de verificación incorrectos"
          }));

        case 4:
          fechaVisita = null; // El administrador debe seleccionar una
          // fecha futura para confirmar la visita.

          if (!(accion === "entrevista")) {
            _context5.next = 9;
            break;
          }

          fechaVisita = new Date(entrevista_fecha);

          if (!(!entrevista_fecha || Number.isNaN(fechaVisita.getTime()) || fechaVisita.getTime() <= Date.now())) {
            _context5.next = 9;
            break;
          }

          return _context5.abrupt("return", res.status(400).json({
            mensaje: "Selecciona una fecha y hora futuras " + "para la visita"
          }));

        case 9:
          if (!(accion !== "entrevista" && observacion.trim().length < 10)) {
            _context5.next = 11;
            break;
          }

          return _context5.abrupt("return", res.status(400).json({
            mensaje: "Escribe una observación de al menos " + "10 caracteres sobre la entrevista"
          }));

        case 11:
          _context5.next = 13;
          return regeneratorRuntime.awrap(pool.connect());

        case 13:
          client = _context5.sent;
          _context5.prev = 14;
          _context5.next = 17;
          return regeneratorRuntime.awrap(client.query("BEGIN"));

        case 17:
          _context5.next = 19;
          return regeneratorRuntime.awrap(client.query("\n        SELECT\n          s.id_solicitud,\n          s.id_objeto,\n          s.estado_verificacion,\n          s.entrevista_fecha,\n          o.estado AS estado_objeto\n        FROM solicitudes s\n        JOIN objetos o\n          ON o.id_objeto=s.id_objeto\n        WHERE s.id_solicitud=$1\n        FOR UPDATE OF s, o\n        ", [id]));

        case 19:
          r = _context5.sent;

          if (r.rows.length) {
            _context5.next = 24;
            break;
          }

          _context5.next = 23;
          return regeneratorRuntime.awrap(client.query("ROLLBACK"));

        case 23:
          return _context5.abrupt("return", res.status(404).json({
            mensaje: "Solicitud no encontrada"
          }));

        case 24:
          caso = r.rows[0];
          estadosAntesVisita = ["pendiente", "posible_coincidencia", "sin_coincidencia"];
          puedeAgendar = accion === "entrevista" && caso.estado_objeto === "activo" && estadosAntesVisita.includes(caso.estado_verificacion);
          puedeDecidir = ["entregado", "rechazado"].includes(accion) && ["entrevista", "verificado"].includes(caso.estado_verificacion) && caso.estado_objeto === "activo" && caso.entrevista_fecha && new Date(caso.entrevista_fecha).getTime() <= Date.now();

          if (!(!puedeAgendar && !puedeDecidir)) {
            _context5.next = 32;
            break;
          }

          _context5.next = 31;
          return regeneratorRuntime.awrap(client.query("ROLLBACK"));

        case 31:
          return _context5.abrupt("return", res.status(409).json({
            mensaje: "La acción no corresponde al estado " + "del caso. Primero confirma la visita " + "y realiza la entrevista."
          }));

        case 32:
          _context5.next = 34;
          return regeneratorRuntime.awrap(client.query("\n        UPDATE solicitudes\n        SET\n          estado_verificacion=$1,\n          observacion_entrevista=$2,\n          entrevista_fecha=\n            CASE\n              WHEN $1='entrevista'\n                THEN $3::timestamptz\n              ELSE entrevista_fecha\n            END,\n          decidido_por=$4,\n          fecha_entrega=\n            CASE\n              WHEN $1='entregado'\n                THEN NOW()\n              ELSE fecha_entrega\n            END\n        WHERE id_solicitud=$5\n        ", [accion, observacion.trim(), fechaVisita ? fechaVisita.toISOString() : null, req.usuario.id_usuario, id]));

        case 34:
          if (!(accion === "entregado")) {
            _context5.next = 39;
            break;
          }

          _context5.next = 37;
          return regeneratorRuntime.awrap(client.query("\n          UPDATE objetos\n          SET\n            estado='resuelto',\n            fecha_actualizacion=NOW()\n          WHERE id_objeto=$1\n          ", [caso.id_objeto]));

        case 37:
          _context5.next = 39;
          return regeneratorRuntime.awrap(client.query("\n          UPDATE solicitudes\n          SET\n            estado_verificacion='rechazado',\n            observacion_entrevista=\n              'Objeto entregado tras verificaci\xF3n administrativa'\n          WHERE id_objeto=$1\n            AND id_solicitud<>$2\n            AND estado_verificacion NOT IN (\n              'rechazado',\n              'entregado'\n            )\n          ", [caso.id_objeto, id]));

        case 39:
          _context5.next = 41;
          return regeneratorRuntime.awrap(client.query("COMMIT"));

        case 41:
          mensajes = {
            entrevista: "Visita confirmada correctamente",
            entregado: "Devolución del objeto registrada",
            rechazado: "Se registró la decisión de no devolver"
          };
          res.json({
            mensaje: mensajes[accion],
            estado: accion
          });
          _context5.next = 51;
          break;

        case 45:
          _context5.prev = 45;
          _context5.t0 = _context5["catch"](14);
          _context5.next = 49;
          return regeneratorRuntime.awrap(client.query("ROLLBACK"));

        case 49:
          console.error(_context5.t0);
          res.status(500).json({
            mensaje: "No se pudo actualizar la verificación"
          });

        case 51:
          _context5.prev = 51;
          client.release();
          return _context5.finish(51);

        case 54:
        case "end":
          return _context5.stop();
      }
    }
  }, null, null, [[14, 45, 51, 54]]);
});
module.exports = router;
//# sourceMappingURL=solicitudes.dev.js.map
