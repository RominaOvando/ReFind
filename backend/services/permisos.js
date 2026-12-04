
const pool = require("../db");

// Busca el rol actual directamente en PostgreSQL.
// No confiamos únicamente en lo que diga el frontend.
async function identificarUsuario(req, res, next) {
  try {
    const r = await pool.query(
      `SELECT id_usuario, rol FROM usuarios
       WHERE id_usuario = $1`,
      [req.usuario.id_usuario]
    );

    if (!r.rows.length) {
      return res.status(401).json({
        mensaje: "Usuario no encontrado"
      });
    }

    req.rolActual = r.rows[0].rol;
    next();
  } catch (error) {
    console.error(error);
    res.status(500).json({
      mensaje: "Error de autorización"
    });
  }
}

function soloAdmin(req, res, next) {
  if (req.rolActual !== "administrador") {
    return res.status(403).json({
      mensaje: "Acceso exclusivo del administrador"
    });
  }
  next();
}

function soloEstudiante(req, res, next) {
  if (req.rolActual !== "estudiante") {
    return res.status(403).json({
      mensaje: "Acceso exclusivo del estudiante"
    });
  }
  next();
}

module.exports = {
  identificarUsuario,
  soloAdmin,
  soloEstudiante
};
