
const express = require("express");
const pool = require("../db");
const verificarToken = require("../middleware/auth");

const {
  identificarUsuario,
  soloAdmin,
  soloEstudiante
} = require("../services/permisos");

const {
  upload,
  guardarImagen,
  leerImagen,
  eliminarImagen
} = require("../services/archivos");

const { compararObjetos } = require("../services/ia");

const router = express.Router();
router.use(verificarToken, identificarUsuario);

const CATEGORIAS = [
  "Electrónica", "Documentos", "Accesorios",
  "Ropa", "Libros", "Llaves", "Otros"
];

const cola = [];
const procesando = new Set();
let trabajando = false;

function fechaValida(v) {
  if (typeof v !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === v &&
    v <= new Date().toISOString().slice(0, 10);
}

function validar(b) {
  if (typeof b.titulo !== "string" ||
      b.titulo.trim().length < 3 ||
      b.titulo.length > 120)
    return "Escribe el nombre general del objeto";

  if (!CATEGORIAS.includes(b.categoria))
    return "Categoría incorrecta";

  if (typeof b.descripcion_propiedad !== "string" ||
      b.descripcion_propiedad.trim().length < 15 ||
      b.descripcion_propiedad.length > 2000)
    return "La descripción debe tener entre 15 y 2000 caracteres";

  for (const [campo, max] of [
    ["marca_declarada", 100],
    ["color_declarado", 100],
    ["tipo_conexion_declarado", 100],
    ["lugar_perdida", 150]
  ]) {
    if (typeof b[campo] !== "string" ||
        b[campo].length > max)
      return "Revisa los campos declarados";
  }

  if (
    !fechaValida(b.fecha_perdida) ||
    !fechaValida(b.fecha_perdida_fin)
  ) {
    return "Las fechas de pérdida son inválidas";
  }

  const dias = (
    Date.parse(b.fecha_perdida_fin + "T00:00:00Z") -
    Date.parse(b.fecha_perdida + "T00:00:00Z")
  ) / 86400000;

  if (!Number.isInteger(dias) || dias < 0 || dias > 2) {
    return "El rango debe abarcar entre 1 y 3 días calendario";
  }

  return null;
}

// =============================================
// IA: COMPARAR BÚSQUEDA CONTRA OBJETOS ACTIVOS
// =============================================

async function procesarBusqueda(id) {
  const consulta = await pool.query(
    "SELECT * FROM busquedas_perdidas WHERE id_busqueda=$1",
    [id]
  );
  const b = consulta.rows[0];

  if (!b || !["pendiente", "error", "analizando"].includes(b.estado))
    return;

  await pool.query(`
    UPDATE busquedas_perdidas
    SET estado='analizando',
        total_comparados=0,
        total_coincidencias=0,
        error_analisis=NULL
    WHERE id_busqueda=$1
  `, [id]);

  const objetos = await pool.query(`
    SELECT * FROM objetos
    WHERE tipo='encontrado'
      AND estado='activo'
      AND ($1='Otros' OR categoria=$1)
    ORDER BY id_objeto
  `, [b.categoria]);

  const imagenAlumno = b.imagen_estudiante
    ? await leerImagen(b.imagen_estudiante)
    : null;

  let comparados = 0;
  let coincidencias = 0;

  for (const objeto of objetos.rows) {
    const vigente = await pool.query(
      "SELECT estado FROM objetos WHERE id_objeto=$1",
      [objeto.id_objeto]
    );
    if (vigente.rows[0]?.estado !== "activo") continue;

    const imagenAdmin = objeto.imagen_privada
      ? await leerImagen(objeto.imagen_privada)
      : null;

    const resultado = await compararObjetos({
      objeto,
      solicitud: b,
      imagenObjeto: imagenAdmin,
      imagenEstudiante: imagenAlumno
    });

    const porcentaje =
      typeof resultado.porcentaje === "number"
        ? resultado.porcentaje : null;

    await pool.query(`
      INSERT INTO coincidencias_busqueda (
        id_busqueda,id_objeto,resultado_ia,porcentaje,estado
      ) VALUES ($1,$2,$3,$4,'pendiente')
      ON CONFLICT (id_busqueda,id_objeto)
      DO UPDATE SET
        resultado_ia=EXCLUDED.resultado_ia,
        porcentaje=EXCLUDED.porcentaje,
        fecha_comparacion=NOW()
      WHERE coincidencias_busqueda.estado='pendiente'
    `, [
      id, objeto.id_objeto,
      JSON.stringify(resultado), porcentaje
    ]);

    comparados++;
    if (porcentaje !== null && porcentaje >= 51)
      coincidencias++;

    await pool.query(`
      UPDATE busquedas_perdidas
      SET total_comparados=$1,total_coincidencias=$2
      WHERE id_busqueda=$3
    `, [comparados, coincidencias, id]);
  }

  await pool.query(`
    UPDATE busquedas_perdidas
    SET estado=$1
    WHERE id_busqueda=$2 AND estado='analizando'
  `, [
    coincidencias > 0 ? "revisando" : "sin_coincidencias",
    id
  ]);
}

function encolar(id) {
  if (procesando.has(id)) return;
  procesando.add(id);
  cola.push(id);
  ejecutarCola();
}

async function ejecutarCola() {
  if (trabajando) return;
  trabajando = true;
  try {
    while (cola.length) {
      const id = cola.shift();
      try {
        await procesarBusqueda(id);
      } catch (e) {
        console.error("Error de IA:", e);
        await pool.query(`
          UPDATE busquedas_perdidas
          SET estado='error',
              error_analisis='No se pudo completar el análisis'
          WHERE id_busqueda=$1 AND estado='analizando'
        `, [id]).catch(console.error);
      } finally {
        procesando.delete(id);
      }
    }
  } finally {
    trabajando = false;
  }
}

// =============================================
// ESTUDIANTE: CREAR BÚSQUEDA
// =============================================

router.post(
  "/",
  soloEstudiante,
  upload.single("imagen"),
  async (req, res) => {
    let imagen = null;
    let guardada = false;
    try {
      const error = validar(req.body);
      if (error) return res.status(400).json({ mensaje: error });

      if (req.file)
        imagen = await guardarImagen(req.file.buffer);

      const b = req.body;
      const r = await pool.query(`
        INSERT INTO busquedas_perdidas (
          id_usuario,titulo,categoria,
          descripcion_propiedad,
          marca_declarada,color_declarado,
          tipo_conexion_declarado,
          lugar_perdida,fecha_perdida,
          fecha_perdida_fin,imagen_estudiante
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        RETURNING id_busqueda
      `, [
        req.usuario.id_usuario,
        b.titulo.trim(), b.categoria,
        b.descripcion_propiedad.trim(),
        b.marca_declarada.trim(),
        b.color_declarado.trim(),
        b.tipo_conexion_declarado.trim(),
        b.lugar_perdida.trim(),
        b.fecha_perdida, b.fecha_perdida_fin, imagen
      ]);

      guardada = true;
      const id = r.rows[0].id_busqueda;
      encolar(id);

      return res.status(201).json({
        mensaje: "Búsqueda registrada. La IA analizará los objetos.",
        id_busqueda: id
      });
    } catch (e) {
      if (imagen && !guardada)
        await eliminarImagen(imagen).catch(console.error);
      console.error(e);
      return res.status(500).json({
        mensaje: "No se pudo registrar la búsqueda"
      });
    }
  }
);

// =============================================
// ESTUDIANTE: MIS BÚSQUEDAS
// =============================================

router.get("/mias", soloEstudiante, async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT b.id_busqueda,b.titulo,b.categoria,
        b.descripcion_propiedad,b.estado,
        b.total_comparados,b.total_coincidencias,
        b.fecha_registro,c.entrevista_fecha
      FROM busquedas_perdidas b
      LEFT JOIN LATERAL (
        SELECT entrevista_fecha
        FROM coincidencias_busqueda
        WHERE id_busqueda=b.id_busqueda
          AND estado='entrevista'
        LIMIT 1
      ) c ON TRUE
      WHERE b.id_usuario=$1
      ORDER BY b.fecha_registro DESC
    `, [req.usuario.id_usuario]);

    return res.json({ busquedas: r.rows });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      mensaje: "No se pudieron consultar tus búsquedas"
    });
  }
});

// =============================================
// ADMINISTRADOR: BÚSQUEDAS Y CANDIDATOS
// =============================================

router.get("/admin", soloAdmin, async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT b.*,
        u.nombre AS estudiante_nombre,
        u.correo AS estudiante_correo
      FROM busquedas_perdidas b
      JOIN usuarios u ON u.id_usuario=b.id_usuario
      ORDER BY b.fecha_registro DESC
    `);

    const busquedas = [];

    for (const b of r.rows) {
      const candidatos = await pool.query(`
        SELECT
          c.id_coincidencia,c.id_objeto,c.porcentaje,
          c.resultado_ia,c.estado,c.entrevista_fecha,
          c.observacion,
          o.titulo AS objeto_titulo,
          o.categoria AS objeto_categoria,
          o.estado AS objeto_estado,
          EXISTS(
            SELECT 1 FROM coincidencias_busqueda activa
            WHERE activa.id_objeto=c.id_objeto
              AND activa.estado='entrevista'
              AND activa.id_coincidencia<>c.id_coincidencia
          ) AS entrevista_ocupada
        FROM coincidencias_busqueda c
        JOIN objetos o ON o.id_objeto=c.id_objeto
        WHERE c.id_busqueda=$1
          AND (c.porcentaje >= 51 OR c.estado<>'pendiente')
        ORDER BY c.porcentaje DESC NULLS LAST
      `, [b.id_busqueda]);

      busquedas.push({
        ...b,
        candidatos: candidatos.rows
      });
    }

    return res.json({ busquedas });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      mensaje: "No se pudieron cargar las coincidencias"
    });
  }
});

// =============================================
// HISTORIAL PERMANENTE
// =============================================

router.get("/historial", async (req, res) => {
  try {
    const admin = req.rolActual === "administrador";

    const r = admin
      ? await pool.query(`
          SELECT * FROM historial_entregas
          ORDER BY fecha_entrega DESC
        `)
      : await pool.query(`
          SELECT id_entrega,id_coincidencia,id_objeto,
            nombre_objeto,nombre_administrador,
            correo_administrador,nombre_estudiante,
            correo_estudiante,fecha_entrega
          FROM historial_entregas
          WHERE id_estudiante=$1
          ORDER BY fecha_entrega DESC
        `, [req.usuario.id_usuario]);

    return res.json({ entregas: r.rows });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      mensaje: "No se pudo consultar el historial"
    });
  }
});

// =============================================
// ADMIN: REINTENTAR ANÁLISIS CON IA
// =============================================

router.post("/:id/reintentar", soloAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0)
    return res.status(400).json({ mensaje: "ID inválido" });

  try {
    const r = await pool.query(
      "SELECT estado FROM busquedas_perdidas WHERE id_busqueda=$1",
      [id]
    );

    if (!r.rows.length)
      return res.status(404).json({
        mensaje: "Búsqueda no encontrada"
      });

    if (r.rows[0].estado !== "error")
      return res.status(409).json({
        mensaje: "Esta búsqueda no requiere reintento"
      });

    encolar(id);
    return res.json({ mensaje: "Análisis enviado a la IA" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({
      mensaje: "No se pudo reintentar el análisis"
    });
  }
});

// =============================================
// ADMIN: PROGRAMAR ENTREVISTA
// =============================================

router.patch(
  "/coincidencias/:id/visita",
  soloAdmin,
  async (req, res) => {
    const id = Number(req.params.id);
    const fecha = new Date(req.body?.fecha);

    if (!Number.isSafeInteger(id) || id <= 0 ||
        Number.isNaN(fecha.getTime()) ||
        fecha.getTime() <= Date.now()) {
      return res.status(400).json({
        mensaje: "Selecciona una fecha futura"
      });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const r = await client.query(`
        SELECT c.id_busqueda,c.id_objeto,c.estado,
          o.estado AS objeto_estado
        FROM coincidencias_busqueda c
        JOIN objetos o ON o.id_objeto=c.id_objeto
        WHERE c.id_coincidencia=$1
        FOR UPDATE OF c,o
      `, [id]);

      if (!r.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({
          mensaje: "Coincidencia no encontrada"
        });
      }

      const c = r.rows[0];

      const b = await client.query(`
        SELECT estado FROM busquedas_perdidas
        WHERE id_busqueda=$1 FOR UPDATE
      `, [c.id_busqueda]);

      if (c.estado !== "pendiente" ||
          c.objeto_estado !== "activo" ||
          !["revisando", "sin_coincidencias"].includes(b.rows[0]?.estado)) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          mensaje: "Este caso no está disponible para agendar"
        });
      }

      // Además del índice SQL comprobamos otra cita.
      const ocupada = await client.query(`
        SELECT id_coincidencia
        FROM coincidencias_busqueda
        WHERE id_objeto=$1 AND estado='entrevista'
        LIMIT 1
      `, [c.id_objeto]);

      if (ocupada.rows.length) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          mensaje: "El objeto ya tiene una entrevista activa"
        });
      }

      await client.query(`
        UPDATE coincidencias_busqueda
        SET estado='entrevista',entrevista_fecha=$1
        WHERE id_coincidencia=$2
      `, [fecha.toISOString(), id]);

      await client.query(`
        UPDATE busquedas_perdidas
        SET estado='entrevista'
        WHERE id_busqueda=$1
      `, [c.id_busqueda]);

      await client.query("COMMIT");

      return res.json({
        mensaje: "Entrevista programada correctamente"
      });
    } catch (e) {
      await client.query("ROLLBACK");
      console.error(e);
      return res.status(e.code === "23505" ? 409 : 500).json({
        mensaje: e.code === "23505"
          ? "El objeto ya tiene una entrevista activa"
          : "No se pudo programar la entrevista"
      });
    } finally {
      client.release();
    }
  }
);

// =============================================
// ADMIN: REPROGRAMAR ENTREVISTA EXISTENTE
// =============================================

router.patch(
  "/coincidencias/:id/reprogramar",
  soloAdmin,
  async (req, res) => {
    const id = Number(req.params.id);
    const valor = req.body?.fecha;

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      typeof valor !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(valor)
    ) {
      return res.status(400).json({
        mensaje: "Fecha de entrevista invalida"
      });
    }

    const fecha = new Date(valor);

    if (
      Number.isNaN(fecha.getTime()) ||
      fecha.getTime() <= Date.now()
    ) {
      return res.status(400).json({
        mensaje: "Selecciona una fecha futura"
      });
    }

    try {
      const resultado = await pool.query(`
        UPDATE coincidencias_busqueda AS c
        SET entrevista_fecha=$1
        FROM objetos AS o
        WHERE c.id_coincidencia=$2
          AND c.id_objeto=o.id_objeto
          AND c.estado='entrevista'
          AND o.estado='activo'
        RETURNING c.id_coincidencia,c.entrevista_fecha
      `, [fecha.toISOString(), id]);

      if (!resultado.rows.length) {
        return res.status(409).json({
          mensaje:
            "No existe una entrevista activa disponible para reprogramar"
        });
      }

      return res.json({
        mensaje: "Entrevista reprogramada correctamente",
        entrevista: resultado.rows[0]
      });

    } catch (e) {
      console.error(e);

      return res.status(500).json({
        mensaje: "No se pudo reprogramar la entrevista"
      });
    }
  }
);

// =============================================
// ADMIN: DECIDIR ENTREGA O NO ENTREGA
// =============================================

router.patch(
  "/coincidencias/:id/decision",
  soloAdmin,
  async (req, res) => {
    const id = Number(req.params.id);
    const { accion, observacion } = req.body || {};

    if (!Number.isSafeInteger(id) || id <= 0 ||
        !["entregado", "rechazado"].includes(accion) ||
        typeof observacion !== "string" ||
        observacion.trim().length < 10 ||
        observacion.length > 2000) {
      return res.status(400).json({
        mensaje: "Completa las observaciones de la entrevista"
      });
    }

    console.log("[REFIND] Usuario autenticado en decisión:", {
  id_usuario: req.usuario?.id_usuario,
  rol: req.usuario?.rol
});

const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const r = await client.query(`
        SELECT c.*,o.estado AS objeto_estado
        FROM coincidencias_busqueda c
        JOIN objetos o ON o.id_objeto=c.id_objeto
        WHERE c.id_coincidencia=$1
        FOR UPDATE OF c,o
      `, [id]);

      if (!r.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({
          mensaje: "Coincidencia no encontrada"
        });
      }

      const c = r.rows[0];

      await client.query(`
        SELECT id_busqueda FROM busquedas_perdidas
        WHERE id_busqueda=$1 FOR UPDATE
      `, [c.id_busqueda]);

      if (c.estado !== "entrevista" ||
          !c.entrevista_fecha ||
          new Date(c.entrevista_fecha) > new Date() ||
          c.objeto_estado !== "activo") {
        await client.query("ROLLBACK");
        return res.status(409).json({
          mensaje: "Primero debe realizarse la entrevista"
        });
      }

      await client.query(`
        UPDATE coincidencias_busqueda
        SET estado=$1,observacion=$2,decidido_por=$3,
          fecha_entrega=CASE
            WHEN $5::boolean THEN NOW()
            ELSE NULL END
        WHERE id_coincidencia=$4
      `, [
        accion, observacion.trim(),
        req.usuario.id_usuario, id
      , accion === "entregado"]);

      if (accion === "entregado") {
        // Todo ocurre en una sola transacción.
        const historial = await client.query(`
          INSERT INTO historial_entregas (
            id_coincidencia,id_busqueda,id_objeto,
            nombre_objeto,id_administrador,
            nombre_administrador,correo_administrador,
            id_estudiante,nombre_estudiante,
            correo_estudiante,observaciones
          )
          SELECT
            c.id_coincidencia,b.id_busqueda,
            o.id_objeto,o.titulo,
            a.id_usuario,a.nombre,a.correo,
            u.id_usuario,u.nombre,u.correo,$2
          FROM coincidencias_busqueda c
          JOIN busquedas_perdidas b
            ON b.id_busqueda=c.id_busqueda
          JOIN objetos o ON o.id_objeto=c.id_objeto
          JOIN usuarios u ON u.id_usuario=b.id_usuario
          JOIN usuarios a ON a.id_usuario=$3
          WHERE c.id_coincidencia=$1
          RETURNING id_entrega
        `, [
          id, observacion.trim(), req.usuario.id_usuario
        ]);

        if (historial.rowCount !== 1)
          throw new Error("No se pudo registrar la entrega");

        // El objeto deja de aparecer solo al entregar.
        await client.query(`
          UPDATE objetos
          SET estado='resuelto',fecha_actualizacion=NOW()
          WHERE id_objeto=$1
        `, [c.id_objeto]);

        await client.query(`
          UPDATE busquedas_perdidas
          SET estado='entregado'
          WHERE id_busqueda=$1
        `, [c.id_busqueda]);

        // Cerrar candidatos todavía pendientes
        // del objeto y de la búsqueda resuelta.
        await client.query(`
          UPDATE coincidencias_busqueda
          SET estado='descartado'
          WHERE id_coincidencia<>$1 AND estado='pendiente'
            AND (id_objeto=$2 OR id_busqueda=$3)
        `, [id, c.id_objeto, c.id_busqueda]);

      } else {
        // Si no se entrega, el objeto sigue activo.
        await client.query(`
          UPDATE busquedas_perdidas
          SET estado='revisando'
          WHERE id_busqueda=$1
        `, [c.id_busqueda]);
      }

      await client.query("COMMIT");

      return res.json({
        mensaje: accion === "entregado"
          ? "Objeto entregado e historial guardado"
          : "Entrevista finalizada sin entrega"
      });
    } catch (e) {
      await client.query("ROLLBACK");
      console.error(e);
      return res.status(e.code === "23505" ? 409 : 500).json({
        mensaje: e.code === "23505"
          ? "La entrega ya fue registrada"
          : "No se pudo registrar la decisión"
      });
    } finally {
      client.release();
    }
  }
);

module.exports = router;

