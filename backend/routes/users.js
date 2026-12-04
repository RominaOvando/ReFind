
const express = require("express");
const pool = require("../db");
const verificarToken = require("../middleware/auth");

const router = express.Router();

const DOMINIO = /^[^\s@]+@universidad\.edu$/i;

router.use(verificarToken);

// CONSULTAR MI PERFIL
router.get("/me", async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT id_usuario,nombre,correo,rol
       FROM usuarios WHERE id_usuario=$1`,
      [req.usuario.id_usuario]
    );

    if (!r.rows.length) {
      return res.status(401).json({
        mensaje: "Usuario no encontrado"
      });
    }

    res.json({ usuario: r.rows[0] });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      mensaje: "Error al cargar el perfil"
    });
  }
});

// EDITAR MI PERFIL
router.put("/me", async (req, res) => {
  try {
    const { nombre, correo } = req.body;

    if (
      typeof nombre !== "string" ||
      nombre.trim().length < 2 ||
      nombre.trim().length > 100 ||
      typeof correo !== "string" ||
      correo.length > 150 ||
      !DOMINIO.test(correo.trim())
    ) {
      return res.status(400).json({
        mensaje:
          "Nombre incorrecto o correo no institucional"
      });
    }

    const r = await pool.query(
      `UPDATE usuarios
       SET nombre=$1,correo=$2
       WHERE id_usuario=$3
       RETURNING id_usuario,nombre,correo,rol`,
      [
        nombre.trim(),
        correo.trim().toLowerCase(),
        req.usuario.id_usuario
      ]
    );

    if (!r.rows.length) {
      return res.status(404).json({
        mensaje: "Usuario no encontrado"
      });
    }

    res.json({
      mensaje: "Perfil actualizado",
      usuario: r.rows[0]
    });

  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        mensaje: "El correo ya está registrado"
      });
    }

    console.error(error);
    res.status(500).json({
      mensaje: "No se pudo actualizar el perfil"
    });
  }
});

module.exports = router;
