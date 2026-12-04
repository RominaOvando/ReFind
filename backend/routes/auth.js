
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../db");

const router = express.Router();

const CORREO_INSTITUCIONAL =
  /^[^\s@]+@universidad\.edu$/i;

// REGISTRO
router.post("/register", async (req, res) => {
  try {
    const { nombre, correo, password } = req.body;

    if (
      typeof nombre !== "string" ||
      typeof correo !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        mensaje: "Completa todos los campos"
      });
    }

    const nombreLimpio = nombre.trim();
    const correoLimpio = correo.trim().toLowerCase();

    if (
      nombreLimpio.length < 2 ||
      nombreLimpio.length > 100
    ) {
      return res.status(400).json({
        mensaje: "Nombre no válido"
      });
    }

    // Solo permitimos este dominio.
    if (
      correoLimpio.length > 150 ||
      !CORREO_INSTITUCIONAL.test(correoLimpio)
    ) {
      return res.status(400).json({
        mensaje:
          "Solo puedes registrarte con @universidad.edu"
      });
    }

    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({
        mensaje:
          "La contraseña debe tener entre 8 y 72 caracteres"
      });
    }

    const hash = await bcrypt.hash(password, 12);

    // Ningún visitante puede registrarse
    // directamente como administrador.
    const resultado = await pool.query(
      `INSERT INTO usuarios
       (nombre, correo, password_hash, rol)
       VALUES ($1, $2, $3, 'estudiante')
       RETURNING id_usuario, nombre, correo, rol`,
      [nombreLimpio, correoLimpio, hash]
    );

    res.status(201).json({
      mensaje: "Cuenta registrada",
      usuario: resultado.rows[0]
    });

  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        mensaje: "El correo ya está registrado"
      });
    }

    console.error(error);
    res.status(500).json({
      mensaje: "Error al registrar usuario"
    });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const { correo, password } = req.body;

    if (
      typeof correo !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        mensaje: "Credenciales incorrectas"
      });
    }

    const correoLimpio = correo.trim().toLowerCase();

    // El acceso también utiliza cuentas
    // con dominio institucional.
    if (!CORREO_INSTITUCIONAL.test(correoLimpio)) {
      return res.status(401).json({
        mensaje: "Utiliza tu correo @universidad.edu"
      });
    }

    const r = await pool.query(
      `SELECT * FROM usuarios WHERE correo = $1`,
      [correoLimpio]
    );

    if (!r.rows.length) {
      return res.status(401).json({
        mensaje: "Correo o contraseña incorrectos"
      });
    }

    const usuario = r.rows[0];
    const correcto = await bcrypt.compare(
      password, usuario.password_hash
    );

    if (!correcto) {
      return res.status(401).json({
        mensaje: "Correo o contraseña incorrectos"
      });
    }

    const token = jwt.sign(
      {
        id_usuario: usuario.id_usuario,
        correo: usuario.correo,
        rol: usuario.rol
      },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    res.json({
      token,
      usuario: {
        id_usuario: usuario.id_usuario,
        nombre: usuario.nombre,
        correo: usuario.correo,
        rol: usuario.rol
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      mensaje: "Error de inicio de sesión"
    });
  }
});

router.post("/logout", (req, res) => {
  res.json({
    mensaje: "Cierra la sesión eliminando el token"
  });
});

module.exports = router;
