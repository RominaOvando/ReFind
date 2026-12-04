
const express = require("express");
const pool = require("../db");
const verificarToken = require("../middleware/auth");

const {
  identificarUsuario,
  soloAdmin
} = require("../services/permisos");

const {
  upload,
  guardarImagen,
  eliminarImagen
} = require("../services/archivos");

const router = express.Router();

const CATEGORIAS = [
  "Electrónica",
  "Documentos",
  "Accesorios",
  "Ropa",
  "Libros",
  "Llaves",
  "Otros"
];

// Validamos datos del administrador.
function validar(body) {
  const {
    titulo, categoria, descripcion,
    marca, color, tipo_conexion,
    caracteristicas_privadas,
    lugar, fecha_evento
  } = body;

  if (
    typeof titulo !== "string" ||
    titulo.trim().length < 3 ||
    titulo.length > 120
  ) return "Nombre genérico incorrecto";

  if (!CATEGORIAS.includes(categoria)) {
    return "Categoría incorrecta";
  }

  for (const [nombre, valor, max] of [
    ["Descripción", descripcion, 2000],
    ["Características", caracteristicas_privadas, 2000],
    ["Lugar", lugar, 150]
  ]) {
    if (
      typeof valor !== "string" ||
      valor.trim().length < 3 ||
      valor.length > max
    ) return `${nombre} incorrecto`;
  }

  for (const valor of [
    marca, color, tipo_conexion
  ]) {
    if (
      typeof valor !== "string" ||
      valor.length > 100
    ) return "Campos privados incorrectos";
  }

  if (
    typeof fecha_evento !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha_evento)
  ) return "Fecha incorrecta";

  const fecha = new Date(fecha_evento + "T00:00:00Z");

  if (
    Number.isNaN(fecha.getTime()) ||
    fecha.toISOString().slice(0, 10) !== fecha_evento ||
    fecha_evento > new Date().toISOString().slice(0, 10)
  ) return "Fecha incorrecta";

  return null;
}

function valores(body) {
  return [
    body.titulo.trim(),
    body.categoria,
    body.descripcion.trim(),
    body.marca.trim(),
    body.color.trim(),
    body.tipo_conexion.trim(),
    body.caracteristicas_privadas.trim(),
    body.lugar.trim(),
    body.fecha_evento
  ];
}

router.use(verificarToken, identificarUsuario);

// =====================================
// CATÁLOGO
// =====================================
router.get("/", async (req, res) => {
  try {
    const busqueda = String(req.query.busqueda || "");
    const categoria = String(req.query.categoria || "");

    if (busqueda.length > 120) {
      return res.status(400).json({
        mensaje: "Búsqueda demasiado larga"
      });
    }

    if (
      categoria &&
      !CATEGORIAS.includes(categoria)
    ) {
      return res.status(400).json({
        mensaje: "Categoría no válida"
      });
    }

    // Únicamente objetos encontrados.
    // Los antiguos registros "perdido"
    // no aparecen en este catálogo.
    const r = await pool.query(
      req.rolActual === "administrador"
        ? `
          SELECT
            id_objeto, titulo, categoria,
            descripcion, marca, color,
            tipo_conexion, caracteristicas_privadas,
            lugar, fecha_evento, estado,
            fecha_publicacion,
            (imagen_privada IS NOT NULL) AS tiene_imagen
          FROM objetos
          WHERE tipo = 'encontrado'
            AND ($1 = '' OR titulo ILIKE '%' || $1 || '%')
            AND ($2 = '' OR categoria = $2)
          ORDER BY fecha_publicacion DESC
          LIMIT 100
        `
        : `
          SELECT
            id_objeto, titulo, categoria, estado
          FROM objetos
          WHERE tipo = 'encontrado'
            AND estado = 'activo'
            AND ($1 = '' OR titulo ILIKE '%' || $1 || '%')
            AND ($2 = '' OR categoria = $2)
          ORDER BY fecha_publicacion DESC
          LIMIT 100
        `,
      [busqueda, categoria]
    );

    res.json({ objetos: r.rows });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      mensaje: "Error al consultar objetos"
    });
  }
});

// =====================================
// CREAR OBJETO
// =====================================
router.post(
  "/",
  soloAdmin,
  upload.single("imagen"),
  async (req, res) => {
    let nuevaImagen = null;

    try {
      const error = validar(req.body);
      if (error) {
        return res.status(400).json({
          mensaje: error
        });
      }

      if (req.file) {
        nuevaImagen = await guardarImagen(
          req.file.buffer
        );
      }

      const params = [
        req.usuario.id_usuario,
        ...valores(req.body),
        nuevaImagen
      ];

      const r = await pool.query(
        `
        INSERT INTO objetos (
          id_usuario, titulo, categoria,
          descripcion, marca, color,
          tipo_conexion, caracteristicas_privadas,
          lugar, fecha_evento, imagen_privada,
          tipo, estado
        )
        VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
          'encontrado','activo'
        )
        RETURNING id_objeto
        `,
        params
      );

      res.status(201).json({
        mensaje: "Objeto registrado",
        objeto: r.rows[0]
      });

    } catch (error) {
      if (nuevaImagen) {
        await eliminarImagen(nuevaImagen);
      }

      console.error(error);
      res.status(500).json({
        mensaje: "No se pudo registrar el objeto"
      });
    }
  }
);

// =====================================
// EDITAR OBJETO DESPUÉS DE PUBLICARLO
// =====================================
router.put(
  "/:id",
  soloAdmin,
  upload.single("imagen"),
  async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        mensaje: "ID no válido"
      });
    }

    const errorValidacion = validar(req.body);
    if (errorValidacion) {
      return res.status(400).json({
        mensaje: errorValidacion
      });
    }

    let nuevaImagen = null;
    let anterior = null;

    try {
      const actual = await pool.query(
        `SELECT imagen_privada
         FROM objetos WHERE id_objeto=$1`,
        [id]
      );

      if (!actual.rows.length) {
        return res.status(404).json({
          mensaje: "Objeto no encontrado"
        });
      }

      anterior = actual.rows[0].imagen_privada;

      if (req.file) {
        nuevaImagen = await guardarImagen(
          req.file.buffer
        );
      }

      const r = await pool.query(
        `
        UPDATE objetos SET
          titulo=$1,
          categoria=$2,
          descripcion=$3,
          marca=$4,
          color=$5,
          tipo_conexion=$6,
          caracteristicas_privadas=$7,
          lugar=$8,
          fecha_evento=$9,
          imagen_privada=COALESCE($10,imagen_privada),
          fecha_actualizacion=NOW()
        WHERE id_objeto=$11
        RETURNING id_objeto
        `,
        [...valores(req.body), nuevaImagen, id]
      );

      // Conservamos la imagen antigua si
      // no se subió una nueva.
      if (nuevaImagen && anterior) {
        await eliminarImagen(anterior);
      }

      res.json({
        mensaje: "Objeto actualizado",
        objeto: r.rows[0]
      });

    } catch (error) {
      if (nuevaImagen) {
        await eliminarImagen(nuevaImagen);
      }

      console.error(error);
      res.status(500).json({
        mensaje: "Error al editar objeto"
      });
    }
  }
);

// =====================================
// ELIMINAR OBJETO
// =====================================
router.delete("/:id", soloAdmin, async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      mensaje: "ID incorrecto"
    });
  }

  try {
    // Evitamos borrar imágenes de solicitudes
    // y registros de verificación existentes.
    const referencias = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM solicitudes WHERE id_objeto=$1`,
      [id]
    );

    if (referencias.rows[0].total > 0) {
      return res.status(409).json({
        mensaje:
          "Este objeto tiene solicitudes. " +
          "Conserva su historial."
      });
    }

    const r = await pool.query(
      `DELETE FROM objetos
       WHERE id_objeto=$1
       RETURNING imagen_privada`,
      [id]
    );

    if (!r.rows.length) {
      return res.status(404).json({
        mensaje: "Objeto no encontrado"
      });
    }

    if (r.rows[0].imagen_privada) {
      await eliminarImagen(
        r.rows[0].imagen_privada
      );
    }

    res.json({ mensaje: "Objeto eliminado" });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      mensaje: "Error al eliminar objeto"
    });
  }
});

module.exports = router;
