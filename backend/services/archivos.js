require("dotenv").config();

const multer = require("multer");
const sharp = require("sharp");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const CARPETA = path.join(
  __dirname,
  "..",
  "uploads_privados"
);

const BUCKET = "refind-privado";

const usarSupabase =
  process.env.STORAGE_PROVIDER === "supabase";

let storage = null;

if (usarSupabase) {
  if (
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    throw new Error(
      "Faltan las credenciales de Supabase"
    );
  }

  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    }
  );

  storage = supabase.storage.from(BUCKET);
}

// Configuracion de subida de imagenes

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024
  },

  fileFilter: (req, file, cb) => {
    const permitidos = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!permitidos.includes(file.mimetype)) {
      return cb(
        new Error("Solo se permiten JPG, PNG y WEBP")
      );
    }

    cb(null, true);
  }
});

// Preparar y comprimir imagenes

async function prepararImagen(buffer) {
  return sharp(buffer, {
    limitInputPixels: 20000000
  })
    .rotate()
    .resize({
      width: 1280,
      height: 1280,
      fit: "inside",
      withoutEnlargement: true
    })
    .jpeg({
      quality: 82
    })
    .toBuffer();
}

// Validar nombres de archivos

function validarNombre(nombre) {
  if (
    typeof nombre !== "string" ||
    !/^[0-9a-f-]{36}\.jpg$/i.test(nombre)
  ) {
    throw new Error("Nombre de imagen invalido");
  }
}

// Guardar fotografia

async function guardarImagen(buffer) {
  const procesada = await prepararImagen(buffer);
  const nombre = crypto.randomUUID() + ".jpg";

  if (usarSupabase) {
    const { error } = await storage.upload(
      nombre,
      procesada,
      {
        contentType: "image/jpeg",
        upsert: false
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    console.log("Imagen guardada en Supabase:", nombre);

  } else {

    await fs.mkdir(CARPETA, {
      recursive: true
    });

    await fs.writeFile(
      path.join(CARPETA, nombre),
      procesada
    );
  }

  return nombre;
}

// Leer fotografia privada

async function leerImagen(nombre) {
  validarNombre(nombre);

  if (usarSupabase) {
    const { data, error } =
      await storage.download(nombre);

    if (error || !data) {
      const e = new Error(
        error?.message || "Fotografia no encontrada"
      );

      if (
        String(error?.statusCode) === "404" ||
        String(error?.status) === "404"
      ) {
        e.code = "ENOENT";
      }

      throw e;
    }

    return Buffer.from(
      await data.arrayBuffer()
    );
  }

  return fs.readFile(
    path.join(CARPETA, nombre)
  );
}

// Eliminar fotografia

async function eliminarImagen(nombre) {
  if (!nombre) return;

  validarNombre(nombre);

  if (usarSupabase) {
    const { error } = await storage.remove([
      nombre
    ]);

    if (error) {
      console.error(
        "Error eliminando imagen:",
        error.message
      );
    }

    return;
  }

  try {
    await fs.unlink(
      path.join(CARPETA, nombre)
    );
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error(
        "Error eliminando imagen:",
        error.message
      );
    }
  }
}

module.exports = {
  upload,
  prepararImagen,
  guardarImagen,
  leerImagen,
  eliminarImagen
};