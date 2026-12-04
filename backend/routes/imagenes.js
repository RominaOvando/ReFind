
const express = require("express");
const pool = require("../db");
const verificarToken = require("../middleware/auth");
const {
  identificarUsuario,
  soloAdmin
} = require("../services/permisos");
const { leerImagen } = require("../services/archivos");

const router = express.Router();

router.use(verificarToken, identificarUsuario);

// Devuelve una fotografía privada con autenticación.
async function enviarImagen(res, nombre) {
  if (!nombre) {
    return res.status(404).json({
      mensaje: "Este registro no tiene fotografía"
    });
  }

  try {
    const imagen = await leerImagen(nombre);

    res.set("Content-Type", "image/jpeg");
    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");

    return res.send(imagen);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({
        mensaje: "Fotografía no encontrada"
      });
    }

    console.error("Error leyendo imagen:", error);

    return res.status(500).json({
      mensaje: "No se pudo leer la fotografía"
    });
  }
}

function obtenerId(req, res) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({
      mensaje: "Identificador inválido"
    });
    return null;
  }

  return id;
}

// =======================================
// FOTOGRAFÍAS DE OBJETOS ENCONTRADOS
// Exclusivas del administrador
// =======================================

router.get("/objetos/:id", soloAdmin, async (req, res) => {
  const id = obtenerId(req, res);
  if (id === null) return;

  try {
    const resultado = await pool.query(
      `
      SELECT imagen_privada
      FROM objetos
      WHERE id_objeto = $1
      `,
      [id]
    );

    if (!resultado.rows.length) {
      return res.status(404).json({
        mensaje: "Objeto no encontrado"
      });
    }

    return await enviarImagen(
      res,
      resultado.rows[0].imagen_privada
    );
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      mensaje: "Error consultando el objeto"
    });
  }
});

// =======================================
// FOTOS DE BÚSQUEDAS DEL ESTUDIANTE
// Administrador o propietario
// =======================================

router.get("/busquedas/:id", async (req, res) => {
  const id = obtenerId(req, res);
  if (id === null) return;

  try {
    const resultado = await pool.query(
      `
      SELECT id_usuario, imagen_estudiante
      FROM busquedas_perdidas
      WHERE id_busqueda = $1
      `,
      [id]
    );

    if (!resultado.rows.length) {
      return res.status(404).json({
        mensaje: "Búsqueda no encontrada"
      });
    }

    const busqueda = resultado.rows[0];

    const esAdmin = req.rolActual === "administrador";
    const propietario =
      Number(busqueda.id_usuario) ===
      Number(req.usuario.id_usuario);

    if (!esAdmin && !propietario) {
      return res.status(403).json({
        mensaje: "No tienes permiso para ver la fotografía"
      });
    }

    return await enviarImagen(
      res,
      busqueda.imagen_estudiante
    );
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      mensaje: "Error consultando la búsqueda"
    });
  }
});

// =======================================
// COMPATIBILIDAD CON SOLICITUDES
// DEL SPRINT ANTERIOR
// =======================================

router.get("/solicitudes/:id", async (req, res) => {
  const id = obtenerId(req, res);
  if (id === null) return;

  try {
    const resultado = await pool.query(
      `
      SELECT id_usuario, imagen_estudiante
      FROM solicitudes
      WHERE id_solicitud = $1
      `,
      [id]
    );

    if (!resultado.rows.length) {
      return res.status(404).json({
        mensaje: "Solicitud no encontrada"
      });
    }

    const solicitud = resultado.rows[0];

    const esAdmin = req.rolActual === "administrador";
    const propietario =
      Number(solicitud.id_usuario) ===
      Number(req.usuario.id_usuario);

    if (!esAdmin && !propietario) {
      return res.status(403).json({
        mensaje: "Acceso denegado"
      });
    }

    return await enviarImagen(
      res,
      solicitud.imagen_estudiante
    );
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      mensaje: "Error consultando la solicitud"
    });
  }
});

module.exports = router;
