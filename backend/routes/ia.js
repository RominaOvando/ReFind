
const express = require("express");
const verificarToken = require("../middleware/auth");
const { upload, prepararImagen } =
  require("../services/archivos");
const { sugerirDatos } =
  require("../services/ia");

const router = express.Router();

// POST /api/ia/sugerir
// Recibe nombre, descripción y foto opcional.
// Devuelve sugerencias sin publicarlas.
router.post(
  "/sugerir",
  verificarToken,
  upload.single("imagen"),
  async (req, res) => {
    try {
      const titulo = req.body.titulo || "";
      const descripcion = req.body.descripcion || "";

      if (
        typeof titulo !== "string" ||
        typeof descripcion !== "string" ||
        titulo.length > 200 ||
        descripcion.length > 3000
      ) {
        return res.status(400).json({
          mensaje: "Texto demasiado largo"
        });
      }

      if (
        !titulo.trim() &&
        !descripcion.trim() &&
        !req.file
      ) {
        return res.status(400).json({
          mensaje: "Escribe un objeto o sube una imagen"
        });
      }

      const imagen = req.file
        ? await prepararImagen(req.file.buffer)
        : null;

      const sugerencias = await sugerirDatos({
        titulo,
        descripcion,
        imagen
      });

      res.json({ sugerencias });

    } catch (error) {
      console.error(error);
      res.status(503).json({
        mensaje: error.message ||
          "No fue posible analizar los datos"
      });
    }
  }
);

module.exports = router;
