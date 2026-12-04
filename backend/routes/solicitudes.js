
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

const {
  compararObjetos
} = require("../services/ia");

const router = express.Router();

router.use(verificarToken, identificarUsuario);

// Comprueba una fecha YYYY-MM-DD.
function fechaValida(valor) {
  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) return false;

  const d = new Date(valor + "T00:00:00Z");

  return !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === valor &&
    valor <= new Date().toISOString().slice(0, 10);
}

// Valida la descripción del estudiante.
function validarSolicitud(b) {
  const id = Number(b.id_objeto);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return "Selecciona un objeto válido";
  }

  const campos = [
    [b.marca_declarada, 100],
    [b.color_declarado, 100],
    [b.tipo_conexion_declarado, 100],
    [b.lugar_perdida, 150]
  ];

  if (campos.some(([v, max]) =>
    typeof v !== "string" || v.length > max
  )) {
    return "Hay campos con datos incorrectos";
  }

  if (
    typeof b.descripcion_propiedad !== "string" ||
    b.descripcion_propiedad.trim().length < 15 ||
    b.descripcion_propiedad.length > 2000
  ) {
    return "Escribe una descripción de al menos 15 caracteres";
  }

  if (!fechaValida(b.fecha_perdida)) {
    return "Selecciona una fecha de pérdida válida";
  }

  return null;
}

// ============================================
// REGISTRAR DESCRIPCIÓN DEL ESTUDIANTE
// ============================================

router.post(
  "/",
  soloEstudiante,
  upload.single("imagen"),
  async (req, res) => {
    let imagenNueva = null;
    let solicitudGuardada = false;

    try {
      const error = validarSolicitud(req.body);

      if (error) {
        return res.status(400).json({
          mensaje: error
        });
      }

      const idObjeto = Number(req.body.id_objeto);

      const rObjeto = await pool.query(
        `
        SELECT *
        FROM objetos
        WHERE id_objeto=$1
          AND tipo='encontrado'
          AND estado='activo'
        `,
        [idObjeto]
      );

      if (!rObjeto.rows.length) {
        return res.status(404).json({
          mensaje: "Objeto no disponible"
        });
      }

      const objeto = rObjeto.rows[0];

      const solicitud = {
        marca_declarada:
          req.body.marca_declarada.trim(),
        color_declarado:
          req.body.color_declarado.trim(),
        tipo_conexion_declarado:
          req.body.tipo_conexion_declarado.trim(),
        descripcion_propiedad:
          req.body.descripcion_propiedad.trim(),
        lugar_perdida:
          req.body.lugar_perdida.trim(),
        fecha_perdida:
          req.body.fecha_perdida
      };

      if (req.file) {
        imagenNueva = await guardarImagen(
          req.file.buffer
        );
      }

      // Conservamos los datos aunque
      // la IA esté temporalmente apagada.
      const insert = await pool.query(
        `
        INSERT INTO solicitudes (
          id_objeto,
          id_usuario,
          marca_declarada,
          color_declarado,
          tipo_conexion_declarado,
          lugar_perdida,
          fecha_perdida,
          descripcion_propiedad,
          imagen_estudiante,
          estado,
          estado_verificacion
        )
        VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,
          'pendiente','pendiente'
        )
        ON CONFLICT (id_objeto,id_usuario)
        DO NOTHING
        RETURNING id_solicitud
        `,
        [
          idObjeto,
          req.usuario.id_usuario,
          solicitud.marca_declarada,
          solicitud.color_declarado,
          solicitud.tipo_conexion_declarado,
          solicitud.lugar_perdida,
          solicitud.fecha_perdida,
          solicitud.descripcion_propiedad,
          imagenNueva
        ]
      );

      if (!insert.rows.length) {
        if (imagenNueva) {
          await eliminarImagen(imagenNueva);
        }

        return res.status(409).json({
          mensaje:
            "Ya registraste una descripción " +
            "para este objeto"
        });
      }

      solicitudGuardada = true;
      const id = insert.rows[0].id_solicitud;

      let avisoIA = null;

      // Una vez registrado, comparamos
      // los datos de las dos personas.
      try {
        const imagenAdmin = objeto.imagen_privada
          ? await leerImagen(objeto.imagen_privada)
          : null;

        const imagenAlumno = imagenNueva
          ? await leerImagen(imagenNueva)
          : null;

        const resultado = await compararObjetos({
          objeto,
          solicitud,
          imagenObjeto: imagenAdmin,
          imagenEstudiante: imagenAlumno
        });

        const estado =
          ["alta", "media"].includes(resultado.nivel)
            ? "posible_coincidencia"
            : "sin_coincidencia";

        await pool.query(
          `
          UPDATE solicitudes
          SET resultado_ia=$1,
              estado_verificacion=$2
          WHERE id_solicitud=$3
          `,
          [
            JSON.stringify(resultado),
            estado,
            id
          ]
        );

      } catch (error) {
        console.error(
          "No se pudo comparar con IA:",
          error
        );

        avisoIA =
          "La descripción se registró. " +
          "Administración podrá realizar " +
          "la comparación posteriormente.";
      }

      res.status(201).json({
        mensaje: "Descripción registrada correctamente",
        id_solicitud: id,
        aviso_ia: avisoIA
      });

    } catch (error) {
      if (imagenNueva && !solicitudGuardada) {
        await eliminarImagen(imagenNueva);
      }

      console.error(error);

      res.status(500).json({
        mensaje: "No se pudo registrar la descripción"
      });
    }
  }
);

// ============================================
// HISTORIAL PRIVADO DEL ESTUDIANTE
// ============================================

router.get(
  "/mis-solicitudes",
  soloEstudiante,
  async (req, res) => {
    try {
      const r = await pool.query(
        `
        SELECT
          s.id_solicitud,
          s.id_objeto,
          s.marca_declarada,
          s.color_declarado,
          s.tipo_conexion_declarado,
          s.lugar_perdida,
          s.fecha_perdida,
          s.descripcion_propiedad,
          s.estado_verificacion,
          s.entrevista_fecha,
          s.fecha_entrega,
          s.fecha_solicitud,
          (s.imagen_estudiante IS NOT NULL)
            AS tiene_imagen,
          o.titulo AS objeto_titulo,
          o.categoria
        FROM solicitudes s
        JOIN objetos o
          ON o.id_objeto=s.id_objeto
        WHERE s.id_usuario=$1
        ORDER BY s.fecha_solicitud DESC
        `,
        [req.usuario.id_usuario]
      );

      // El estudiante no recibe el informe IA
      // ni los datos privados del administrador.
      res.json({
        solicitudes: r.rows
      });

    } catch (error) {
      console.error(error);

      res.status(500).json({
        mensaje: "Error al consultar solicitudes"
      });
    }
  }
);

// ============================================
// SOLICITUDES PARA EL ADMINISTRADOR
// ============================================

router.get(
  "/",
  soloAdmin,
  async (req, res) => {
    try {
      const r = await pool.query(
        `
        SELECT
          s.*,
          o.titulo AS objeto_titulo,
          o.categoria,
          u.nombre AS estudiante_nombre,
          u.correo AS estudiante_correo,
          (s.imagen_estudiante IS NOT NULL)
            AS tiene_imagen
        FROM solicitudes s
        JOIN objetos o
          ON s.id_objeto=o.id_objeto
        JOIN usuarios u
          ON s.id_usuario=u.id_usuario
        ORDER BY s.fecha_solicitud DESC
        `
      );

      res.json({
        solicitudes: r.rows
      });

    } catch (error) {
      console.error(error);

      res.status(500).json({
        mensaje: "Error al consultar solicitudes"
      });
    }
  }
);

// ============================================
// COMPARAR NUEVAMENTE CON IA
// ============================================

router.post(
  "/:id/comparar",
  soloAdmin,
  async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        mensaje: "ID de solicitud incorrecto"
      });
    }

    try {
      const r = await pool.query(
        `
        SELECT
          s.*,
          o.titulo,
          o.categoria,
          o.marca,
          o.color,
          o.tipo_conexion,
          o.descripcion,
          o.caracteristicas_privadas,
          o.lugar,
          o.fecha_evento,
          o.imagen_privada
        FROM solicitudes s
        JOIN objetos o
          ON s.id_objeto=o.id_objeto
        WHERE s.id_solicitud=$1
        `,
        [id]
      );

      if (!r.rows.length) {
        return res.status(404).json({
          mensaje: "Solicitud no encontrada"
        });
      }

      const fila = r.rows[0];

      const estadosComparables = [
        "pendiente",
        "posible_coincidencia",
        "sin_coincidencia"
      ];

      if (
        !estadosComparables.includes(
          fila.estado_verificacion
        )
      ) {
        return res.status(409).json({
          mensaje:
            "Esta solicitud ya está en proceso " +
            "de entrevista o ha sido cerrada"
        });
      }

      const imagenObjeto = fila.imagen_privada
        ? await leerImagen(fila.imagen_privada)
        : null;

      const imagenEstudiante =
        fila.imagen_estudiante
          ? await leerImagen(
              fila.imagen_estudiante
            )
          : null;

      const resultado = await compararObjetos({
        objeto: fila,
        solicitud: fila,
        imagenObjeto,
        imagenEstudiante
      });

      const estado =
        ["alta", "media"].includes(resultado.nivel)
          ? "posible_coincidencia"
          : "sin_coincidencia";

      // Solo actualizamos si el caso no pasó
      // a entrevista mientras respondía la IA.
      const actualizado = await pool.query(
        `
        UPDATE solicitudes
        SET resultado_ia=$1,
            estado_verificacion=$2
        WHERE id_solicitud=$3
          AND estado_verificacion IN (
            'pendiente',
            'posible_coincidencia',
            'sin_coincidencia'
          )
        RETURNING id_solicitud
        `,
        [
          JSON.stringify(resultado),
          estado,
          id
        ]
      );

      if (!actualizado.rows.length) {
        return res.status(409).json({
          mensaje:
            "El estado cambió durante la comparación"
        });
      }

      res.json({
        mensaje: "Comparación completada",
        resultado
      });

    } catch (error) {
      console.error(error);

      res.status(503).json({
        mensaje:
          "No se pudo realizar la comparación con IA"
      });
    }
  }
);

// ============================================
// CONFIRMAR VISITA / DEVOLVER / NO DEVOLVER
// ============================================

router.patch(
  "/:id/verificar",
  soloAdmin,
  async (req, res) => {
    const id = Number(req.params.id);

    const {
      accion,
      entrevista_fecha,
      observacion
    } = req.body || {};

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !["entrevista", "entregado", "rechazado"]
        .includes(accion) ||
      typeof observacion !== "string" ||
      observacion.length > 2000
    ) {
      return res.status(400).json({
        mensaje: "Datos de verificación incorrectos"
      });
    }

    let fechaVisita = null;

    // El administrador debe seleccionar una
    // fecha futura para confirmar la visita.
    if (accion === "entrevista") {
      fechaVisita = new Date(entrevista_fecha);

      if (
        !entrevista_fecha ||
        Number.isNaN(fechaVisita.getTime()) ||
        fechaVisita.getTime() <= Date.now()
      ) {
        return res.status(400).json({
          mensaje:
            "Selecciona una fecha y hora futuras " +
            "para la visita"
        });
      }
    }

    // Para devolver o rechazar hace falta
    // explicar brevemente el motivo.
    if (
      accion !== "entrevista" &&
      observacion.trim().length < 10
    ) {
      return res.status(400).json({
        mensaje:
          "Escribe una observación de al menos " +
          "10 caracteres sobre la entrevista"
      });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Bloqueamos los registros afectados para
      // evitar dos entregas simultáneas.
      const r = await client.query(
        `
        SELECT
          s.id_solicitud,
          s.id_objeto,
          s.estado_verificacion,
          s.entrevista_fecha,
          o.estado AS estado_objeto
        FROM solicitudes s
        JOIN objetos o
          ON o.id_objeto=s.id_objeto
        WHERE s.id_solicitud=$1
        FOR UPDATE OF s, o
        `,
        [id]
      );

      if (!r.rows.length) {
        await client.query("ROLLBACK");

        return res.status(404).json({
          mensaje: "Solicitud no encontrada"
        });
      }

      const caso = r.rows[0];

      const estadosAntesVisita = [
        "pendiente",
        "posible_coincidencia",
        "sin_coincidencia"
      ];

      const puedeAgendar =
        accion === "entrevista" &&
        caso.estado_objeto === "activo" &&
        estadosAntesVisita.includes(
          caso.estado_verificacion
        );

      const puedeDecidir =
        ["entregado", "rechazado"].includes(accion) &&
        ["entrevista", "verificado"].includes(
          caso.estado_verificacion
        ) &&
        caso.estado_objeto === "activo" &&
        caso.entrevista_fecha &&
        new Date(caso.entrevista_fecha).getTime()
          <= Date.now();

      if (!puedeAgendar && !puedeDecidir) {
        await client.query("ROLLBACK");

        return res.status(409).json({
          mensaje:
            "La acción no corresponde al estado " +
            "del caso. Primero confirma la visita " +
            "y realiza la entrevista."
        });
      }

      await client.query(
        `
        UPDATE solicitudes
        SET
          estado_verificacion=$1,
          observacion_entrevista=$2,
          entrevista_fecha=
            CASE
              WHEN $1='entrevista'
                THEN $3::timestamptz
              ELSE entrevista_fecha
            END,
          decidido_por=$4,
          fecha_entrega=
            CASE
              WHEN $1='entregado'
                THEN NOW()
              ELSE fecha_entrega
            END
        WHERE id_solicitud=$5
        `,
        [
          accion,
          observacion.trim(),
          fechaVisita
            ? fechaVisita.toISOString()
            : null,
          req.usuario.id_usuario,
          id
        ]
      );

      if (accion === "entregado") {
        // Solo cerramos el objeto cuando
        // se confirma su devolución física.
        await client.query(
          `
          UPDATE objetos
          SET
            estado='resuelto',
            fecha_actualizacion=NOW()
          WHERE id_objeto=$1
          `,
          [caso.id_objeto]
        );

        // Cerramos otros reclamos relacionados
        // para evitar nuevas devoluciones.
        await client.query(
          `
          UPDATE solicitudes
          SET
            estado_verificacion='rechazado',
            observacion_entrevista=
              'Objeto entregado tras verificación administrativa'
          WHERE id_objeto=$1
            AND id_solicitud<>$2
            AND estado_verificacion NOT IN (
              'rechazado',
              'entregado'
            )
          `,
          [caso.id_objeto, id]
        );
      }

      // Si no se devuelve, solo se rechaza
      // la solicitud. El objeto sigue disponible.
      await client.query("COMMIT");

      const mensajes = {
        entrevista:
          "Visita confirmada correctamente",
        entregado:
          "Devolución del objeto registrada",
        rechazado:
          "Se registró la decisión de no devolver"
      };

      res.json({
        mensaje: mensajes[accion],
        estado: accion
      });

    } catch (error) {
      await client.query("ROLLBACK");

      console.error(error);

      res.status(500).json({
        mensaje:
          "No se pudo actualizar la verificación"
      });

    } finally {
      client.release();
    }
  }
);

module.exports = router;
