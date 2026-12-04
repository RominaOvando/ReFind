
const multer = require("multer");
const sharp = require("sharp");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const CARPETA = path.join(
  __dirname,
  "..",
  "uploads_privados"
);

// Recibe imágenes temporalmente en memoria.
// Límite: una imagen de 5 MB.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (
      !["image/jpeg", "image/png", "image/webp"]
        .includes(file.mimetype)
    ) {
      return cb(new Error(
        "Solo se permiten imágenes JPG, PNG o WEBP"
      ));
    }
    cb(null, true);
  }
});

// Normaliza la imagen a JPEG.
// Al regenerarla también se eliminan
// los metadatos originales.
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
    .jpeg({ quality: 82 })
    .toBuffer();
}

// Guarda con un nombre aleatorio que
// no contiene datos del usuario.
async function guardarImagen(buffer) {
  await fs.mkdir(CARPETA, { recursive: true });
  const procesada = await prepararImagen(buffer);
  const nombre = crypto.randomUUID() + ".jpg";
  await fs.writeFile(
    path.join(CARPETA, nombre),
    procesada
  );
  return nombre;
}

// Solo acepta nombres que nosotros generamos.
async function leerImagen(nombre) {
  if (
    typeof nombre !== "string" ||
    !/^[0-9a-f-]{36}\.jpg$/i.test(nombre)
  ) {
    throw new Error("Nombre de imagen inválido");
  }

  return fs.readFile(path.join(CARPETA, nombre));
}

async function eliminarImagen(nombre) {
  if (!nombre) return;
  try {
    const archivo = path.join(CARPETA, nombre);
    await fs.unlink(archivo);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("No se pudo borrar imagen", error);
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
