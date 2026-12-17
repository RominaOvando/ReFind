import {
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode
} from "react";

import "./sprintFinal.css";
import "./styles.css";

const API = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:3000/api"
).replace(/\/$/, "");

const CATEGORIAS = [
  "Electrónica",
  "Documentos",
  "Accesorios",
  "Ropa",
  "Libros",
  "Llaves",
  "Otros"
];

type Usuario = {
  id_usuario: number;
  nombre: string;
  correo: string;
  rol: "administrador" | "estudiante";
};

type Objeto = {
  id_objeto: number;
  titulo: string;
  categoria: string;
  estado: string;
  descripcion?: string;
  marca?: string;
  color?: string;
  tipo_conexion?: string;
  caracteristicas_privadas?: string;
  lugar?: string;
  fecha_evento?: string;
  tiene_imagen?: boolean;
};

type Candidato = {
  id_coincidencia: number;
  id_objeto: number;
  objeto_titulo: string;
  objeto_estado: string;
  objeto_categoria: string;
  estado: string;
  porcentaje: number | null;
  resultado_ia?: {
    resumen?: string;
    nivel?: string;
    coincidencias?: string[];
    diferencias?: string[];
    ambiguedades?: string[];
  };
  entrevista_fecha?: string;
  entrevista_ocupada?: boolean;
};

type Busqueda = {
  imagen_estudiante?: string | null;

  id_busqueda: number;
  titulo: string;
  categoria: string;
  descripcion_propiedad: string;
  estado: string;
  total_comparados: number;
  estudiante_nombre?: string;
  estudiante_correo?: string;
  entrevista_fecha?: string | null;
  candidatos?: Candidato[];
};

type Entrega = {
  id_entrega: number;
  id_objeto: number;
  nombre_objeto: string;
  id_administrador?: number;
  nombre_administrador: string;
  correo_administrador: string;
  id_estudiante?: number;
  nombre_estudiante: string;
  correo_estudiante: string;
  fecha_entrega: string;
  observaciones?: string;
};

type Pantalla =
  | "inicio"
  | "objetos"
  | "registrar"
  | "buscar"
  | "solicitudes"
  | "entrevistas"
  | "historial"
  | "perfil";

const OBJETO_INICIAL = {
  titulo: "",
  categoria: "Otros",
  descripcion: "",
  marca: "",
  color: "",
  tipo_conexion: "",
  caracteristicas_privadas: "",
  lugar: "",
  fecha_evento: ""
};

const BUSQUEDA_INICIAL = {
  titulo: "",
  categoria: "Otros",
  descripcion_propiedad: "",
  marca_declarada: "",
  color_declarado: "",
  tipo_conexion_declarado: "",
  lugar_perdida: "",
  fecha_perdida: "",
  fecha_perdida_fin: ""
};

const ESTADOS: Record<string, string> = {
  pendiente: "Pendiente",
  analizando: "Comparando con IA",
  revisando: "En revisión",
  sin_coincidencias: "Sin coincidencias",
  entrevista: "Entrevista programada",
  entregado: "Entregado",
  rechazado: "No entregado",
  descartado: "Descartado",
  error: "Error de análisis"
};

function fecha(valor?: string | null) {
  if (!valor) return "Sin fecha";

  const d = new Date(valor);

  return Number.isNaN(d.getTime())
    ? "Fecha no disponible"
    : d.toLocaleString("es-BO");
}

function categoriaAutomatica(texto: string) {
  const s = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (
    /carg|celul|telefon|laptop|comput|audif|usb|tablet|mouse|teclad|adaptador/.test(s)
  ) return "Electrónica";

  if (
    /carnet|cedul|licenc|pasaport|credencial|document|tarjeta/.test(s)
  ) return "Documentos";

  if (
    /mochila|bolso|billetera|cartera|reloj|pulsera|lentes/.test(s)
  ) return "Accesorios";

  if (
    /polera|camisa|chompa|chaqueta|gorra|pantalon|zapato/.test(s)
  ) return "Ropa";

  if (/libro|cuaderno|agenda|manual/.test(s)) {
    return "Libros";
  }

  if (/llave|llavero/.test(s)) {
    return "Llaves";
  }

  return "Otros";
}

function Campo({
  nombre,
  obligatorio = false,
  children
}: {
  nombre: string;
  obligatorio?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="rf-final-field">
      <span>
        {nombre}
        {obligatorio && <b> *</b>}
      </span>
      {children}
    </label>
  );
}

// ============================================
// FOTOGRAFÍA PRIVADA CON TOKEN
// ============================================

function FotoSegura({
  ruta,
  titulo
}: {
  ruta: string;
  titulo: string;
}) {
  const [imagen, setImagen] = useState<string | null>(null);
  const [estado, setEstado] = useState("cargando");

  useEffect(() => {
    let activo = true;
    let url: string | null = null;
    const controlador = new AbortController();

    setImagen(null);
    setEstado("cargando");

    async function cargar() {
      try {
        const token = localStorage.getItem("refind_token");

        if (!token) {
          throw new Error("No hay sesión");
        }

        const respuesta = await fetch(API + ruta, {
          headers: {
            Authorization: "Bearer " + token
          },
          signal: controlador.signal
        });

        if (!respuesta.ok) {
          throw new Error("Fotografía no disponible");
        }

        const blob = await respuesta.blob();

        if (!activo) return;

        url = URL.createObjectURL(blob);
        setImagen(url);
        setEstado("lista");
      } catch {
        if (activo) {
          setImagen(null);
          setEstado("sin-imagen");
        }
      }
    }

    void cargar();

    return () => {
      activo = false;
      controlador.abort();

      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [ruta]);

  return (
    <div className="rf-photo-box">
      {imagen && estado === "lista" ? (
        <img
          src={imagen}
          alt={titulo}
          loading="lazy"
        />
      ) : (
        <div className="rf-photo-empty">
          <span>▧</span>
          <small>
            {estado === "cargando"
              ? "Cargando..."
              : "Sin fotografía"}
          </small>
        </div>
      )}
    </div>
  );
}

// ============================================
// APLICACIÓN REFIND
// ============================================

export default function App() {

  // REFIND-MENU-HAMBURGUESA-V1
  const [menuAbierto, setMenuAbierto] = useState(false);

  useEffect(() => {
    function cerrarConEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuAbierto(false);
      }
    }

    window.addEventListener(
      "keydown",
      cerrarConEscape
    );

    return () => {
      window.removeEventListener(
        "keydown",
        cerrarConEscape
      );
    };
  }, []);


  const [token, setToken] = useState(
    localStorage.getItem("refind_token") || ""
  );

  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [registro, setRegistro] = useState(false);

  const [pantalla, setPantalla] =
    useState<Pantalla>("inicio");

  const [objetos, setObjetos] = useState<Objeto[]>([]);
  const [busquedas, setBusquedas] = useState<Busqueda[]>([]);
  const [entregas, setEntregas] = useState<Entrega[]>([]);

  const [editando, setEditando] = useState<Objeto | null>(null);
  const [objeto, setObjeto] = useState({ ...OBJETO_INICIAL });
  const [busqueda, setBusqueda] = useState({
    ...BUSQUEDA_INICIAL
  });

  const [foto, setFoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");

  const [filtro, setFiltro] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState("");

  const [citas, setCitas] =
    useState<Record<number, string>>({});

  const [reprogramaciones, setReprogramaciones] =
    useState<Record<number, string>>({});

  const [notas, setNotas] =
    useState<Record<number, string>>({});

  const [nombrePerfil, setNombrePerfil] = useState("");
  const [correoPerfil, setCorreoPerfil] = useState("");

  const [ocupado, setOcupado] = useState(false);
  const [analizando, setAnalizando] = useState(false);

  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const admin = usuario?.rol === "administrador";

  // ========================================
  // PETICIONES AL BACKEND
  // ========================================

  async function api(
    ruta: string,
    opciones: RequestInit = {}
  ) {
    const headers = new Headers(opciones.headers);

    if (!(opciones.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }

    if (token) {
      headers.set("Authorization", "Bearer " + token);
    }

    let respuesta: Response;

    try {
      respuesta = await fetch(API + ruta, {
        ...opciones,
        headers
      });
    } catch {
      throw new Error(
        "No se pudo conectar con el backend"
      );
    }

    let datos;

    try {
      datos = await respuesta.json();
    } catch {
      throw new Error(
        `Respuesta inesperada del servidor (${respuesta.status})`
      );
    }

    if (!respuesta.ok) {
      throw new Error(
        datos.mensaje ||
        `Error HTTP ${respuesta.status}`
      );
    }

    return datos;
  }

  function limpiar() {
    setError("");
    setMensaje("");
  }

  function manejarError(e: unknown) {
    setError(
      e instanceof Error
        ? e.message
        : "Ocurrió un error inesperado"
    );
  }

  // ========================================
  // VISTA PREVIA DE FOTOGRAFÍAS
  // ========================================

  useEffect(() => {
    if (!foto) {
      setPreview("");
      return;
    }

    const url = URL.createObjectURL(foto);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [foto]);

  // ========================================
  // SESIÓN
  // ========================================

  useEffect(() => {
    let activo = true;

    if (!token) {
      setCargando(false);
      return;
    }

    fetch(API + "/users/me", {
      headers: {
        Authorization: "Bearer " + token
      }
    })
      .then(async r => {
        if (!r.ok) throw new Error("Sesión inválida");
        return r.json();
      })
      .then(r => {
        if (!activo) return;

        setUsuario(r.usuario);
        setNombrePerfil(r.usuario.nombre);
        setCorreoPerfil(r.usuario.correo);
      })
      .catch(() => {
        if (!activo) return;

        localStorage.removeItem("refind_token");
        setToken("");
        setUsuario(null);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [token]);

  // ========================================
  // AUTENTICACIÓN
  // ========================================

  async function autenticar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    limpiar();

    const datos = new FormData(e.currentTarget);

    const correo = String(
      datos.get("correo") || ""
    ).trim().toLowerCase();

    const password = String(
      datos.get("password") || ""
    );

    if (!/^[^\s@]+@universidad\.edu$/.test(correo)) {
      setError(
        "Debes utilizar un correo @universidad.edu"
      );
      return;
    }

    if (
      registro &&
      password !== datos.get("confirmar")
    ) {
      setError("Las contraseñas no coinciden");
      return;
    }

    setOcupado(true);

    try {
      if (registro) {
        await api("/auth/register", {
          method: "POST",
          body: JSON.stringify({
            nombre: String(datos.get("nombre") || ""),
            correo,
            password
          })
        });

        setRegistro(false);
        setMensaje(
          "Cuenta creada correctamente. Inicia sesión."
        );
      } else {
        const r = await api("/auth/login", {
          method: "POST",
          body: JSON.stringify({ correo, password })
        });

        localStorage.setItem("refind_token", r.token);
        setToken(r.token);
        setUsuario(r.usuario);

        setNombrePerfil(r.usuario.nombre);
        setCorreoPerfil(r.usuario.correo);
        setPantalla("inicio");
      }
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  function salir() {
    localStorage.removeItem("refind_token");
    setToken("");
    setUsuario(null);
    setPantalla("inicio");
    limpiar();
  }

  // ========================================
  // CONSULTAS
  // ========================================

  async function cargarObjetos() {
    const q = new URLSearchParams();

    if (filtro) q.set("busqueda", filtro);
    if (categoriaFiltro) q.set("categoria", categoriaFiltro);

    const r = await api("/objetos?" + q.toString());
    setObjetos(r.objetos || []);
  }

  async function cargarBusquedas() {
    const r = await api(
      admin
        ? "/busquedas/admin"
        : "/busquedas/mias"
    );

    setBusquedas(r.busquedas || []);
  }

  async function cargarHistorial() {
    try {
      const r = await api("/busquedas/historial");
      setEntregas(r.entregas || []);
    } catch (e) {
      setEntregas([]);

      throw new Error(
        (e instanceof Error ? e.message : "Error") +
        ". Comprueba que el backend activo tenga " +
        "GET /api/busquedas/historial."
      );
    }
  }

  async function ir(p: Pantalla) {
    limpiar();
    setPantalla(p);
    window.scrollTo(0, 0);

    setOcupado(true);

    try {
      if (p === "objetos") {
        await cargarObjetos();
      }

      if (p === "solicitudes" || p === "entrevistas") {
        await cargarBusquedas();
      }

      if (p === "historial") {
        await cargarHistorial();
      }
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  // ========================================
  // OBJETOS
  // ========================================

  function nuevoObjeto() {
    setEditando(null);
    setObjeto({ ...OBJETO_INICIAL });
    setFoto(null);
    void ir("registrar");
  }

  function editarObjeto(o: Objeto) {
    setEditando(o);

    setObjeto({
      titulo: o.titulo,
      categoria: o.categoria,
      descripcion: o.descripcion || "",
      marca: o.marca || "",
      color: o.color || "",
      tipo_conexion: o.tipo_conexion || "",
      caracteristicas_privadas:
        o.caracteristicas_privadas || "",
      lugar: o.lugar || "",
      fecha_evento:
        o.fecha_evento?.slice(0, 10) || ""
    });

    setFoto(null);
    void ir("registrar");
  }

  function nuevaBusqueda() {
    setBusqueda({ ...BUSQUEDA_INICIAL });
    setFoto(null);
    void ir("buscar");
  }

  // ========================================
  // INTELIGENCIA ARTIFICIAL
  // ========================================

  async function sugerir(imagen?: File) {
    limpiar();

    const titulo = admin
      ? objeto.titulo
      : busqueda.titulo;

    const descripcion = admin
      ? objeto.descripcion
      : busqueda.descripcion_propiedad;

    if (
      !titulo &&
      !descripcion &&
      !imagen &&
      !foto
    ) {
      setError(
        "Escribe un nombre o selecciona una fotografía"
      );
      return;
    }

    const f = new FormData();
    f.append("titulo", titulo);
    f.append("descripcion", descripcion);

    if (imagen || foto) {
      f.append("imagen", (imagen || foto)!);
    }

    setAnalizando(true);

    try {
      const r = await api("/ia/sugerir", {
        method: "POST",
        body: f
      });

      const s = r.sugerencias || {};

      if (admin) {
        setObjeto(v => ({
          ...v,
          titulo: s.titulo || v.titulo,
          categoria: s.categoria || v.categoria,
          descripcion: s.descripcion || v.descripcion,
          marca: s.marca || v.marca,
          color: s.color || v.color,
          tipo_conexion:
            s.tipo_conexion || v.tipo_conexion,
          caracteristicas_privadas:
            s.caracteristicas_privadas ||
            v.caracteristicas_privadas
        }));
      } else {
        setBusqueda(v => ({
          ...v,
          titulo: s.titulo || v.titulo,
          categoria: s.categoria || v.categoria,
          descripcion_propiedad:
            s.descripcion || v.descripcion_propiedad,
          marca_declarada:
            s.marca || v.marca_declarada,
          color_declarado:
            s.color || v.color_declarado,
          tipo_conexion_declarado:
            s.tipo_conexion ||
            v.tipo_conexion_declarado
        }));
      }

      setMensaje(
        "IA aplicada. Revisa las sugerencias antes de guardar."
      );
    } catch (e) {
      manejarError(e);
    } finally {
      setAnalizando(false);
    }
  }

  async function fotoCambiada(
    e: ChangeEvent<HTMLInputElement>
  ) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    const permitidos = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (
      archivo.size > 5 * 1024 * 1024 ||
      !permitidos.includes(archivo.type)
    ) {
      setError(
        "Solo se aceptan JPG, PNG o WEBP de hasta 5 MB."
      );
      return;
    }

    setFoto(archivo);
    await sugerir(archivo);
  }

  async function guardarObjeto(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    limpiar();
    setOcupado(true);

    try {
      const f = new FormData();

      Object.entries(objeto).forEach(([k, v]) => {
        f.append(k, v);
      });

      if (foto) f.append("imagen", foto);

      await api(
        editando
          ? `/objetos/${editando.id_objeto}`
          : "/objetos",
        {
          method: editando ? "PUT" : "POST",
          body: f
        }
      );

      setFoto(null);
      await ir("objetos");
      setMensaje("Objeto guardado correctamente");
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  async function eliminarObjeto(o: Objeto) {
    if (!confirm(`¿Eliminar ${o.titulo}?`)) return;

    setOcupado(true);

    try {
      await api(`/objetos/${o.id_objeto}`, {
        method: "DELETE"
      });

      await cargarObjetos();
      setMensaje("Objeto eliminado");
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  // ========================================
  // BÚSQUEDA DE OBJETO PERDIDO
  // ========================================

  async function enviarBusqueda(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    limpiar();
    setOcupado(true);

    try {
      const f = new FormData();

      Object.entries(busqueda).forEach(([k, v]) => {
        f.append(k, v);
      });

      if (foto) f.append("imagen", foto);

      const inicio = Date.parse(
        busqueda.fecha_perdida + "T00:00:00Z"
      );

      const fin = Date.parse(
        busqueda.fecha_perdida_fin + "T00:00:00Z"
      );

      const dias = (fin - inicio) / 86400000;

      if (
        !Number.isInteger(dias) ||
        dias < 0 ||
        dias > 2 ||
        fin > Date.now()
      ) {
        throw new Error(
          "Selecciona un rango válido de 1 a 3 días, sin fechas futuras."
        );
      }

      await api("/busquedas", {
        method: "POST",
        body: f
      });

      setFoto(null);
      await ir("solicitudes");

      setMensaje(
        "Búsqueda creada. La IA comparará los objetos disponibles."
      );
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  // ========================================
  // ENTREVISTAS
  // ========================================

  async function programarCita(id: number) {
    const valor = citas[id];
    const d = new Date(valor);

    if (
      !valor ||
      Number.isNaN(d.getTime()) ||
      d.getTime() <= Date.now()
    ) {
      setError("Selecciona una fecha y hora futuras");
      return;
    }

    limpiar();
    setOcupado(true);

    try {
      await api(
        `/busquedas/coincidencias/${id}/visita`,
        {
          method: "PATCH",
          body: JSON.stringify({
            fecha: d.toISOString()
          })
        }
      );

      await ir("entrevistas");
      setMensaje("Entrevista programada");
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  async function reprogramarCita(id: number) {
    const valor = reprogramaciones[id];
    const nuevaFecha = new Date(valor);

    if (
      !valor ||
      Number.isNaN(nuevaFecha.getTime()) ||
      nuevaFecha.getTime() <= Date.now()
    ) {
      setError("Selecciona una nueva fecha y hora futuras");
      return;
    }

    limpiar();
    setOcupado(true);

    try {
      await api(
        `/busquedas/coincidencias/${id}/reprogramar`,
        {
          method: "PATCH",
          body: JSON.stringify({
            fecha: nuevaFecha.toISOString()
          })
        }
      );

      setReprogramaciones(v => ({
        ...v,
        [id]: ""
      }));

      await ir("entrevistas");
      setMensaje("Entrevista reprogramada correctamente");
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  async function decidirEntrega(
    id: number,
    accion: "entregado" | "rechazado"
  ) {
    const observacion = (notas[id] || "").trim();

    if (observacion.length < 10) {
      setError(
        "Escribe al menos 10 caracteres en observaciones"
      );
      return;
    }

    const pregunta =
      accion === "entregado"
        ? "¿Confirmas que verificaste al propietario y entregaste físicamente el objeto?"
        : "¿Confirmas que el objeto NO fue entregado?";

    if (!confirm(pregunta)) return;

    limpiar();
    setOcupado(true);

    try {
      await api(
        `/busquedas/coincidencias/${id}/decision`,
        {
          method: "PATCH",
          body: JSON.stringify({
            accion,
            observacion
          })
        }
      );

      await ir(
        accion === "entregado"
          ? "historial"
          : "entrevistas"
      );

      setMensaje(
        accion === "entregado"
          ? "Entrega registrada correctamente"
          : "El objeto continúa disponible"
      );
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  async function reintentar(id: number) {
    setOcupado(true);

    try {
      const r = await api(
        `/busquedas/${id}/reintentar`,
        { method: "POST" }
      );

      await cargarBusquedas();
      setMensaje(r.mensaje);
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  // ========================================
  // PERFIL
  // ========================================

  async function guardarPerfil(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    limpiar();
    setOcupado(true);

    try {
      const r = await api("/users/me", {
        method: "PUT",
        body: JSON.stringify({
          nombre: nombrePerfil,
          correo: correoPerfil
        })
      });

      setUsuario(r.usuario);
      setMensaje("Perfil actualizado");
    } catch (e) {
      manejarError(e);
    } finally {
      setOcupado(false);
    }
  }

  // ========================================
  // PANTALLA DE CARGA
  // ========================================

  if (cargando) {
    return (
      <div className="rf-final-loading">
        Preparando ReFind...
      </div>
    );
  }

  // ========================================
  // LOGIN Y REGISTRO
  // ========================================

  if (!usuario) {
    return (
      <div className="rf-auth">
        <section className="rf-auth-hero">
          <div className="rf-brand">
            <span className="rf-brand-icon">R</span>
            ReFind
          </div>

          <div>
            <span className="rf-kicker">
              SISTEMA UNIVERSITARIO
            </span>

            <h1>Cada objeto tiene dueño.</h1>

            <p>
              Recupera lo que perdiste con inteligencia
              artificial y verificación administrativa.
            </p>
          </div>

          <small>ReFind · Objetos perdidos</small>
        </section>

        <section className="rf-auth-right">
          <form
            className="rf-auth-card rf-form"
            onSubmit={autenticar}
          >
            <h2>
              {registro
                ? "Crear cuenta"
                : "Iniciar sesión"}
            </h2>

            <p>Utiliza tu correo institucional.</p>

            {error && (
              <div className="rf-alert rf-error">
                {error}
              </div>
            )}

            {mensaje && (
              <div className="rf-alert rf-success">
                {mensaje}
              </div>
            )}

            {registro && (
              <Campo nombre="Nombre completo" obligatorio>
                <input
                  name="nombre"
                  placeholder="Ej. Ana Pérez"
                  minLength={2}
                  required
                />
              </Campo>
            )}

            <Campo nombre="Correo institucional" obligatorio>
              <input
                name="correo"
                type="email"
                placeholder="nombre@universidad.edu"
                required
              />
            </Campo>

            <Campo nombre="Contraseña" obligatorio>
              <input
                name="password"
                type="password"
                minLength={registro ? 8 : 1}
                required
              />
            </Campo>

            {registro && (
              <Campo nombre="Confirmar contraseña" obligatorio>
                <input
                  name="confirmar"
                  type="password"
                  minLength={8}
                  required
                />
              </Campo>
            )}

            <button
              className="rf-primary"
              disabled={ocupado}
            >
              {registro
                ? "Crear cuenta"
                : "Iniciar sesión"}
            </button>

            <button
              type="button"
              className="rf-link-button"
              onClick={() => {
                limpiar();
                setRegistro(!registro);
              }}
            >
              {registro
                ? "Ya tengo cuenta"
                : "¿No tienes cuenta? Regístrate"}
            </button>
          </form>
        </section>
      </div>
    );
  }

  // ========================================
  // MENÚS INDEPENDIENTES
  // ========================================

  const menu: {
    p: Pantalla;
    titulo: string;
    icono: string;
  }[] = admin
    ? [
        { p: "inicio", titulo: "Inicio", icono: "⌂" },
        { p: "objetos", titulo: "Objetos", icono: "◈" },
        { p: "solicitudes", titulo: "Solicitudes e IA", icono: "✦" },
        { p: "entrevistas", titulo: "Entrevistas", icono: "◷" },
        { p: "historial", titulo: "Historial", icono: "▤" },
        { p: "perfil", titulo: "Mi perfil", icono: "◉" }
      ]
    : [
        { p: "inicio", titulo: "Inicio", icono: "⌂" },
        { p: "buscar", titulo: "Buscar objeto", icono: "⌕" },
        { p: "solicitudes", titulo: "Mis solicitudes", icono: "▤" },
        { p: "entrevistas", titulo: "Mis entrevistas", icono: "◷" },
        { p: "historial", titulo: "Mis entregas", icono: "✓" },
        { p: "perfil", titulo: "Mi perfil", icono: "◉" }
      ];

  const titulos: Record<Pantalla, string> = {
    inicio: "Inicio",
    objetos: "Objetos registrados",
    registrar: editando ? "Editar objeto" : "Registrar objeto",
    buscar: "Buscar mi objeto",
    solicitudes: admin ? "Solicitudes e IA" : "Mis solicitudes",
    entrevistas: admin ? "Entrevistas" : "Mis entrevistas",
    historial: admin ? "Historial de entregas" : "Mis entregas",
    perfil: "Mi perfil"
  };

  const candidatos = busquedas.flatMap(b =>
    (b.candidatos || []).map(c => ({ b, c }))
  );

  const pendientes = candidatos.filter(
    x => x.c.estado === "pendiente"
  );

  const entrevistas = candidatos
    .filter(x => x.c.estado === "entrevista")
    .sort(
      (a, b) =>
        new Date(a.c.entrevista_fecha || 0).getTime() -
        new Date(b.c.entrevista_fecha || 0).getTime()
    );

  // ========================================
  // INTERFAZ PRINCIPAL
  // ========================================

  return (
    <div className="rf-layout rf-final-layout">

    <header className="rf-mobile-topbar">
      <div className="rf-mobile-brand">
        <span className="rf-mobile-logo">R</span>
        <strong>ReFind</strong>
      </div>

      <button
        type="button"
        className="rf-hamburger"
        aria-label={
          menuAbierto
            ? "Cerrar menú"
            : "Abrir menú"
        }
        aria-expanded={menuAbierto}
        aria-controls="rf-menu-movil"
        onClick={() =>
          setMenuAbierto(v => !v)
        }
      >
        {menuAbierto ? "✕" : "☰"}
      </button>
    </header>

    {menuAbierto && (
      <button
        type="button"
        className="rf-mobile-overlay"
        aria-label="Cerrar menú"
        onClick={() => setMenuAbierto(false)}
      />
    )}


      {/* MENÚ LATERAL */}

      <aside
    id="rf-menu-movil"
    className={
      "rf-sidebar" +
      (menuAbierto ? " rf-menu-abierto" : "")
    }
    onClickCapture={e => {
      const elemento = e.target as HTMLElement;

      if (elemento.closest("button")) {
        setMenuAbierto(false);
      }
    }}
  >
        <div className="rf-brand">
          <span className="rf-brand-icon">R</span>
          ReFind
        </div>

        <div className="rf-sidebar-label">
          NAVEGACIÓN
        </div>

        {menu.map(m => (
          <button
            key={m.p}
            className={
              pantalla === m.p ||
              (pantalla === "registrar" && m.p === "objetos")
                ? "rf-active"
                : ""
            }
            onClick={() => void ir(m.p)}
          >
            {m.icono}
            <span>{m.titulo}</span>
          </button>
        ))}

        <div className="rf-sidebar-bottom">
          <div className="rf-account">
            <span className="rf-avatar">
              {usuario.nombre.charAt(0).toUpperCase()}
            </span>

            <div>
              <strong>{usuario.nombre}</strong>
              <small>
                {admin ? "Administrador" : "Estudiante"}
              </small>
            </div>
          </div>

          <button onClick={salir}>
            ↪ <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* CONTENIDO */}

      <main className="rf-main">

        <header className="rf-topbar">
          <div>
            <span className="rf-eyebrow">
              REFIND / PLATAFORMA UNIVERSITARIA
            </span>

            <h1>{titulos[pantalla]}</h1>
          </div>

          <span className="rf-role">
            {admin ? "Administrador" : "Estudiante"}
          </span>
        </header>

        {error && (
          <div className="rf-alert rf-error">
            {error}
          </div>
        )}

        {mensaje && (
          <div className="rf-alert rf-success">
            {mensaje}
          </div>
        )}

        {/* ===================================
            INICIO
        =================================== */}

        {pantalla === "inicio" && (
          <div className="rf-final-space">

            <section className="rf-welcome rf-final-welcome">
              <div>
                <span className="rf-kicker">
                  BIENVENIDO A REFIND
                </span>

                <h2>
                  ¡Hola, {usuario.nombre.split(" ")[0]}!
                </h2>

                <p>
                  {admin
                    ? "Gestiona objetos encontrados, solicitudes y devoluciones en un espacio organizado."
                    : "Describe lo que perdiste, consulta tus solicitudes y recupera tus pertenencias."}
                </p>

                <button
                  className="rf-white-button"
                  onClick={
                    admin
                      ? nuevoObjeto
                      : nuevaBusqueda
                  }
                >
                  {admin
                    ? "+ Registrar objeto"
                    : "Buscar mi objeto"}
                </button>
              </div>

              <div className="rf-welcome-art">
                R
              </div>
            </section>

            <h3>Accesos rápidos</h3>

            <div className="rf-final-grid">
              <button
                className="rf-final-tile"
                onClick={
                  admin
                    ? nuevoObjeto
                    : nuevaBusqueda
                }
              >
                <strong>
                  ◈ {admin ? "Objetos" : "Buscar objeto"}
                </strong>
                <small>Ir a la sección</small>
              </button>

              <button
                className="rf-final-tile"
                onClick={() => void ir("entrevistas")}
              >
                <strong>◷ Entrevistas</strong>
                <small>Consultar citas programadas</small>
              </button>
            </div>

          </div>
        )}

        {/* ===================================
            ADMINISTRADOR: OBJETOS
        =================================== */}

        {pantalla === "objetos" && admin && (
          <div className="rf-final-space">

            <div className="rf-final-heading">
              <div>
                <h2>Gestión de objetos encontrados</h2>
                <p>
                  Conserva fotografías y características
                  privadas para identificar a sus dueños.
                </p>
              </div>

              <button
                className="rf-primary rf-inline"
                onClick={nuevoObjeto}
              >
                + Registrar objeto
              </button>
            </div>

            <form
              className="rf-final-filters"
              onSubmit={e => {
                e.preventDefault();
                void ir("objetos");
              }}
            >
              <input
                value={filtro}
                placeholder="Ej. Cargador, billetera o carnet"
                onChange={e => setFiltro(e.target.value)}
              />

              <select
                value={categoriaFiltro}
                onChange={e =>
                  setCategoriaFiltro(e.target.value)
                }
              >
                <option value="">Todas las categorías</option>
                {CATEGORIAS.map(c => (
                  <option key={c}>{c}</option>
                ))}
              </select>

              <button className="rf-primary rf-inline">
                Buscar
              </button>
            </form>

            <h3>
              Objetos disponibles (
                {objetos.filter(o => o.estado === "activo").length}
              )
            </h3>

            <div className="rf-final-grid">
              {objetos
                .filter(o => o.estado === "activo")
                .map(o => (
                  <article
                    className="rf-final-card rf-object-card"
                    key={o.id_objeto}
                  >
                    <FotoSegura
                      ruta={`/imagenes/objetos/${o.id_objeto}`}
                      titulo={`Fotografía de ${o.titulo}`}
                    />

                    <span className="rf-final-chip">
                      {o.categoria}
                    </span>

                    <h3>{o.titulo}</h3>

                    <p>
                      {o.descripcion ||
                        "Objeto bajo custodia de administración"}
                    </p>

                    <div className="rf-final-actions">
                      <button
                        className="rf-secondary"
                        onClick={() => editarObjeto(o)}
                      >
                        Editar
                      </button>

                      <button
                        className="rf-secondary"
                        disabled={ocupado}
                        onClick={() =>
                          void eliminarObjeto(o)
                        }
                      >
                        Eliminar
                      </button>
                    </div>
                  </article>
                ))}
            </div>

            {!objetos.some(o => o.estado === "activo") && (
              <div className="rf-final-empty">
                No hay objetos disponibles.
              </div>
            )}

          </div>
        )}

        {/* ===================================
            REGISTRO Y EDICIÓN DE OBJETOS
        =================================== */}

        {pantalla === "registrar" && admin && (
          <div className="rf-final-space">

            <div className="rf-final-heading">
              <h2>
                {editando
                  ? "Editar objeto encontrado"
                  : "Registrar objeto encontrado"}
              </h2>

              <button
                className="rf-secondary"
                onClick={() => void ir("objetos")}
              >
                Volver
              </button>
            </div>

            <form
              className="rf-final-card rf-final-form"
              onSubmit={guardarObjeto}
            >

              <Campo nombre="Fotografía privada">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={fotoCambiada}
                />
              </Campo>

              {preview && (
                <img
                  className="rf-final-preview"
                  src={preview}
                  alt="Vista previa del objeto"
                />
              )}

              <div className="rf-final-ai">
                <span>
                  ✦ Sugerencias automáticas con Qwen3-VL
                </span>

                <button
                  type="button"
                  className="rf-secondary"
                  disabled={analizando}
                  onClick={() => void sugerir()}
                >
                  {analizando
                    ? "Analizando..."
                    : "Sugerir con IA"}
                </button>
              </div>

              <div className="rf-final-grid">

                <Campo nombre="Nombre general" obligatorio>
                  <input
                    required
                    minLength={3}
                    maxLength={120}
                    placeholder="Ej. Cargador de celular"
                    value={objeto.titulo}
                    onChange={e =>
                      setObjeto(v => ({
                        ...v,
                        titulo: e.target.value,
                        categoria:
                          categoriaAutomatica(e.target.value)
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Categoría" obligatorio>
                  <select
                    value={objeto.categoria}
                    onChange={e =>
                      setObjeto(v => ({
                        ...v,
                        categoria: e.target.value
                      }))
                    }
                  >
                    {CATEGORIAS.map(c => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Campo>

              </div>

              <Campo nombre="Descripción general" obligatorio>
                <textarea
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={3}
                  placeholder="Ej. Encontrado sobre una mesa del aula 204."
                  value={objeto.descripcion}
                  onChange={e =>
                    setObjeto(v => ({
                      ...v,
                      descripcion: e.target.value
                    }))
                  }
                />
              </Campo>

              <div className="rf-final-grid">

                <Campo nombre="Marca">
                  <input
                    placeholder="Ej. Samsung"
                    value={objeto.marca}
                    onChange={e =>
                      setObjeto(v => ({
                        ...v,
                        marca: e.target.value
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Color">
                  <input
                    placeholder="Ej. Negro"
                    value={objeto.color}
                    onChange={e =>
                      setObjeto(v => ({
                        ...v,
                        color: e.target.value
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Tipo de conexión">
                  <input
                    placeholder="Ej. USB-C"
                    value={objeto.tipo_conexion}
                    onChange={e =>
                      setObjeto(v => ({
                        ...v,
                        tipo_conexion: e.target.value
                      }))
                    }
                  />
                </Campo>

              </div>

              <Campo nombre="Características privadas" obligatorio>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  placeholder="Ej. Tiene una pequeña raya debajo del conector y cinta en el cable."
                  value={objeto.caracteristicas_privadas}
                  onChange={e =>
                    setObjeto(v => ({
                      ...v,
                      caracteristicas_privadas: e.target.value
                    }))
                  }
                />
              </Campo>

              <p className="rf-final-help">
                Estas características son para verificar al
                propietario. No se muestran públicamente.
              </p>

              <div className="rf-final-grid">

                <Campo nombre="Lugar encontrado" obligatorio>
                  <input
                    required
                    placeholder="Ej. Biblioteca, segundo piso"
                    value={objeto.lugar}
                    onChange={e =>
                      setObjeto(v => ({
                        ...v,
                        lugar: e.target.value
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Fecha" obligatorio>
                  <input
                    type="date"
                    required
                    value={objeto.fecha_evento}
                    onChange={e =>
                      setObjeto(v => ({
                        ...v,
                        fecha_evento: e.target.value
                      }))
                    }
                  />
                </Campo>

              </div>

              <button
                className="rf-primary rf-inline"
                disabled={ocupado}
              >
                {editando
                  ? "Guardar cambios"
                  : "Registrar objeto"}
              </button>

            </form>
          </div>
        )}

        {/* ===================================
            ESTUDIANTE: BUSCAR OBJETO
        =================================== */}

        {pantalla === "buscar" && !admin && (
          <div className="rf-final-space">

            <h2>Describe el objeto que perdiste</h2>

            <p>
              ReFind comparará tu descripción con los objetos
              encontrados. Los detalles privados se mantienen
              protegidos.
            </p>

            <form
              className="rf-final-card rf-final-form"
              onSubmit={enviarBusqueda}
            >

              {/* FOTOGRAFÍA DE REFERENCIA AL PRINCIPIO */}

              <Campo nombre="Fotografía de referencia">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={fotoCambiada}
                />
              </Campo>

              {preview && (
                <img
                  className="rf-final-preview"
                  src={preview}
                  alt="Fotografía de referencia"
                />
              )}

              {/* NOMBRE GENERAL Y CATEGORÍA */}

              <div className="rf-final-grid">

                <Campo nombre="Nombre general" obligatorio>
                  <input
                    required
                    minLength={3}
                    maxLength={120}
                    placeholder="Ej. Cargador de laptop"
                    value={busqueda.titulo}
                    onChange={e =>
                      setBusqueda(v => ({
                        ...v,
                        titulo: e.target.value,
                        categoria: categoriaAutomatica(e.target.value)
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Categoría" obligatorio>
                  <select
                    value={busqueda.categoria}
                    onChange={e =>
                      setBusqueda(v => ({
                        ...v,
                        categoria: e.target.value
                      }))
                    }
                  >
                    {CATEGORIAS.map(c => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Campo>

              </div>

              {/* DESCRIPCIÓN */}

              <Campo nombre="Descripción de propiedad" obligatorio>
                <textarea
                  required
                  minLength={15}
                  maxLength={2000}
                  rows={4}
                  placeholder="Ej. Perdí un cargador Lenovo negro. Tiene una pequeña raya junto al conector."
                  value={busqueda.descripcion_propiedad}
                  onChange={e =>
                    setBusqueda(v => ({
                      ...v,
                      descripcion_propiedad: e.target.value
                    }))
                  }
                />
              </Campo>

              {/* CARACTERÍSTICAS */}

              <div className="rf-final-grid">

                <Campo nombre="Marca">
                  <input
                    placeholder="Ej. Lenovo"
                    value={busqueda.marca_declarada}
                    onChange={e =>
                      setBusqueda(v => ({
                        ...v,
                        marca_declarada: e.target.value
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Color">
                  <input
                    placeholder="Ej. Negro"
                    value={busqueda.color_declarado}
                    onChange={e =>
                      setBusqueda(v => ({
                        ...v,
                        color_declarado: e.target.value
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Tipo de conexión">
                  <input
                    placeholder="Ej. USB-C"
                    value={busqueda.tipo_conexion_declarado}
                    onChange={e =>
                      setBusqueda(v => ({
                        ...v,
                        tipo_conexion_declarado: e.target.value
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Lugar donde lo perdiste">
                  <input
                    placeholder="Ej. Laboratorio de computación"
                    value={busqueda.lugar_perdida}
                    onChange={e =>
                      setBusqueda(v => ({
                        ...v,
                        lugar_perdida: e.target.value
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Fecha inicial de pérdida" obligatorio>
                  <input
                    type="date"
                    required
                    max={new Date().toISOString().slice(0, 10)}
                    value={busqueda.fecha_perdida}
                    onChange={e =>
                      setBusqueda(v => ({
                        ...v,
                        fecha_perdida: e.target.value
                      }))
                    }
                  />
                </Campo>

                <Campo nombre="Fecha final de pérdida (máximo 3 días)" obligatorio>
                  <input
                    type="date"
                    required
                    min={busqueda.fecha_perdida || undefined}
                    max={
                      busqueda.fecha_perdida
                        ? new Date(
                            Date.parse(busqueda.fecha_perdida + "T00:00:00Z")
                            + 2 * 86400000
                          ).toISOString().slice(0, 10)
                        : new Date().toISOString().slice(0, 10)
                    }
                    value={busqueda.fecha_perdida_fin}
                    onChange={e =>
                      setBusqueda(v => ({
                        ...v,
                        fecha_perdida_fin: e.target.value
                      }))
                    }
                  />
                </Campo>

              </div>

              {/* INTELIGENCIA ARTIFICIAL */}

              <div className="rf-final-ai">
                <span>
                  ✦ Inteligencia artificial para ayudarte
                </span>

                <button
                  className="rf-secondary"
                  type="button"
                  disabled={analizando}
                  onClick={() => void sugerir()}
                >
                  {analizando
                    ? "Analizando..."
                    : "Sugerir descripción"}
                </button>
              </div>

              {/* BUSCAR COINCIDENCIAS */}

              <button
                className="rf-primary rf-inline"
                disabled={ocupado}
              >
                Buscar coincidencias
              </button>

            </form>
          </div>
        )}
        {/* ===================================
            SOLICITUDES E IA
        =================================== */}

        {pantalla === "solicitudes" && (
          <div className="rf-final-space">

            <div className="rf-final-heading">
              <div>
                <h2>
                  {admin
                    ? "Solicitudes e IA"
                    : "Mis solicitudes"}
                </h2>

                <p>
                  {admin
                    ? "Revisa las coincidencias y las fotografías antes de programar entrevistas."
                    : "Consulta el progreso de tus búsquedas."}
                </p>
              </div>

              <button
                className="rf-secondary"
                onClick={() => void ir("solicitudes")}
              >
                ↻ Actualizar
              </button>
            </div>

            {admin ? (
              <>
                {busquedas
                  .filter(b =>
                    ["analizando", "error"].includes(b.estado) ||
                    pendientes.some(
                      x => x.b.id_busqueda === b.id_busqueda
                    )
                  )
                  .map(b => (
                    <article
                      className="rf-final-card"
                      key={b.id_busqueda}
                    >
                      <div className="rf-final-heading">
                        <div>
                          <small>
                            SOLICITUD #{b.id_busqueda}
                          </small>

                          <h3>{b.titulo}</h3>

                          <p>
                            {b.estudiante_nombre} ·{" "}
                            {b.estudiante_correo}
                          </p>
                        </div>

                        <span className="rf-final-chip">
                          {ESTADOS[b.estado] || b.estado}
                        </span>
                      </div>

                      <div className="rf-request-photo">
                        
  {/* REFIND_FOTOS_OPCIONALES_V1 */}
  {b.imagen_estudiante ? (
    <FotoSegura
                          ruta={`/imagenes/busquedas/${b.id_busqueda}`}
                          titulo={`Fotografía enviada por ${b.estudiante_nombre || "estudiante"}`}
                        />
  ) : (
    <div className="rf-photo-box">
      <div className="rf-photo-empty">
        <span>▧</span>
        <small>Sin fotografía</small>
      </div>
    </div>
  )}


                        <p>{b.descripcion_propiedad}</p>
                      </div>

                      {b.estado === "error" && (
                        <button
                          className="rf-secondary"
                          onClick={() =>
                            void reintentar(b.id_busqueda)
                          }
                        >
                          Reintentar comparación
                        </button>
                      )}

                      {pendientes
                        .filter(
                          x =>
                            x.b.id_busqueda === b.id_busqueda
                        )
                        .map(({ c }) => (
                          <div
                            className="rf-final-subcard"
                            key={c.id_coincidencia}
                          >

                            <div className="rf-final-heading">
                              <strong>{c.objeto_titulo}</strong>

                              <strong>
                                {c.porcentaje == null
                                  ? "—"
                                  : Math.round(c.porcentaje) + "%"}
                              </strong>
                            </div>

                            <div className="rf-request-photo">
                              <FotoSegura
                                ruta={`/imagenes/objetos/${c.id_objeto}`}
                                titulo={`Objeto encontrado: ${c.objeto_titulo}`}
                              />

                              <p>
                                {c.resultado_ia?.resumen ||
                                  "Coincidencia pendiente de revisión"}
                              </p>
                            </div>

                            {c.entrevista_ocupada ? (
                              <p className="rf-final-warning">
                                Este objeto ya tiene una
                                entrevista activa.
                              </p>
                            ) : (
                              <div className="rf-final-actions">

                                <input
                                  type="datetime-local"
                                  value={
                                    citas[c.id_coincidencia] || ""
                                  }
                                  onChange={e =>
                                    setCitas(v => ({
                                      ...v,
                                      [c.id_coincidencia]:
                                        e.target.value
                                    }))
                                  }
                                />

                                <button
                                  className="rf-primary rf-inline"
                                  disabled={
                                    ocupado ||
                                    !citas[c.id_coincidencia]
                                  }
                                  onClick={() =>
                                    void programarCita(
                                      c.id_coincidencia
                                    )
                                  }
                                >
                                  Programar entrevista
                                </button>

                              </div>
                            )}
                          </div>
                        ))}
                    </article>
                  ))}
              </>
            ) : (
              <>
                {busquedas
                  .filter(
                    b =>
                      ![
                        "entrevista",
                        "entregado"
                      ].includes(b.estado)
                  )
                  .map(b => (
                    <article
                      className="rf-final-card"
                      key={b.id_busqueda}
                    >

                      <div className="rf-final-heading">
                        <h3>{b.titulo}</h3>

                        <span className="rf-final-chip">
                          {ESTADOS[b.estado] || b.estado}
                        </span>
                      </div>

                      <p>{b.descripcion_propiedad}</p>

                      <small>
                        {b.total_comparados || 0} objetos
                        comparados
                      </small>

                    </article>
                  ))}
              </>
            )}

          </div>
        )}

        {/* ===================================
            ENTREVISTAS INDEPENDIENTES
        =================================== */}

        {pantalla === "entrevistas" && (
          <div className="rf-final-space">

            <div className="rf-final-heading">
              <div>
                <h2>
                  {admin
                    ? "Entrevistas programadas"
                    : "Mis entrevistas"}
                </h2>

                <p>
                  {admin
                    ? "Comprueba que la persona conoce las características privadas del objeto."
                    : "Revisa las citas para recuperar tus pertenencias."}
                </p>
              </div>

              <button
                className="rf-secondary"
                onClick={() => void ir("entrevistas")}
              >
                ↻ Actualizar
              </button>
            </div>

            {admin ? (
              entrevistas.map(({ b, c }) => (
                <article
                  className="rf-final-card"
                  key={c.id_coincidencia}
                >

                  <div className="rf-final-heading">
                    <h3>{c.objeto_titulo}</h3>

                    <span className="rf-final-chip">
                      Programada
                    </span>
                  </div>

                  <div className="rf-request-photo">
                    <FotoSegura
                      ruta={`/imagenes/objetos/${c.id_objeto}`}
                      titulo="Fotografía del objeto encontrado"
                    />

                    
  {/* REFIND_FOTOS_OPCIONALES_V1 */}
  {b.imagen_estudiante ? (
    <FotoSegura
                      ruta={`/imagenes/busquedas/${b.id_busqueda}`}
                      titulo="Fotografía del estudiante"
                    />
  ) : (
    <div className="rf-photo-box">
      <div className="rf-photo-empty">
        <span>▧</span>
        <small>Sin fotografía</small>
      </div>
    </div>
  )}

                  </div>

                  <div className="rf-final-grid">
                    <div>
                      <small>Estudiante</small>
                      <strong>{b.estudiante_nombre}</strong>
                      <p>{b.estudiante_correo}</p>
                    </div>

                    <div>
                      <small>Fecha de entrevista</small>
                      <strong>
                        {fecha(c.entrevista_fecha)}
                      </strong>
                    </div>
                  </div>

                  <div className="rf-final-subcard">
                    <strong>Reprogramar entrevista</strong>

                    <p>
                      Puedes modificar la fecha y hora
                      sin cancelar la entrevista.
                    </p>

                    <div className="rf-final-grid">
                      <Campo nombre="Nueva fecha y hora">
                        <input
                          type="datetime-local"
                          value={
                            reprogramaciones[c.id_coincidencia] || ""
                          }
                          onChange={e =>
                            setReprogramaciones(v => ({
                              ...v,
                              [c.id_coincidencia]: e.target.value
                            }))
                          }
                        />
                      </Campo>

                      <button
                        type="button"
                        className="rf-primary rf-inline"
                        disabled={
                          ocupado ||
                          !reprogramaciones[c.id_coincidencia]
                        }
                        onClick={() =>
                          void reprogramarCita(c.id_coincidencia)
                        }
                      >
                        Guardar nueva fecha
                      </button>
                    </div>
                  </div>

                  <div className="rf-final-subcard">
                    <strong>
                      Descripción declarada por el estudiante
                    </strong>

                    <p>{b.descripcion_propiedad}</p>
                  </div>

                  <Campo
                    nombre="Observaciones de la entrevista"
                    obligatorio
                  >
                    <textarea
                      rows={4}
                      maxLength={2000}
                      placeholder="Ej. El estudiante identificó correctamente marca, color, señales y detalles privados del objeto."
                      value={
                        notas[c.id_coincidencia] || ""
                      }
                      onChange={e =>
                        setNotas(v => ({
                          ...v,
                          [c.id_coincidencia]:
                            e.target.value
                        }))
                      }
                    />
                  </Campo>

                  <div className="rf-final-actions">
                    <button
                      className="rf-primary rf-inline"
                      disabled={
                        ocupado ||
                        new Date(
                          c.entrevista_fecha || 0
                        ).getTime() > Date.now() ||
                        (
                          notas[c.id_coincidencia] || ""
                        ).trim().length < 10
                      }
                      onClick={() =>
                        void decidirEntrega(
                          c.id_coincidencia,
                          "entregado"
                        )
                      }
                    >
                      Confirmar entrega
                    </button>

                    <button
                      className="rf-secondary"
                      disabled={
                        ocupado ||
                        new Date(
                          c.entrevista_fecha || 0
                        ).getTime() > Date.now() ||
                        (
                          notas[c.id_coincidencia] || ""
                        ).trim().length < 10
                      }
                      onClick={() =>
                        void decidirEntrega(
                          c.id_coincidencia,
                          "rechazado"
                        )
                      }
                    >
                      No se entregó
                    </button>
                  </div>

                </article>
              ))
            ) : (
              busquedas
                .filter(b => b.estado === "entrevista")
                .map(b => (
                  <article
                    className="rf-final-card"
                    key={b.id_busqueda}
                  >
                    <h3>{b.titulo}</h3>

                    <div className="rf-final-date">
                      <small>Fecha de entrevista</small>
                      <strong>
                        {fecha(b.entrevista_fecha)}
                      </strong>
                    </div>

                    <p>
                      Acude a administración con pruebas
                      de propiedad del objeto.
                    </p>
                  </article>
                ))
            )}

            {(
              admin
                ? entrevistas.length === 0
                : !busquedas.some(
                    b => b.estado === "entrevista"
                  )
            ) && (
              <div className="rf-final-empty">
                No hay entrevistas programadas.
              </div>
            )}

          </div>
        )}

        {/* ===================================
            HISTORIAL PERMANENTE
        =================================== */}

        {pantalla === "historial" && (
          <div className="rf-final-space">

            <div className="rf-final-heading">
              <div>
                <h2>
                  {admin
                    ? "Historial de entregas"
                    : "Mis entregas"}
                </h2>

                <p>
                  Registro de objetos devueltos a sus dueños.
                </p>
              </div>

              <button
                className="rf-secondary"
                onClick={() => void ir("historial")}
              >
                ↻ Actualizar
              </button>
            </div>

            {entregas.map(h => (
              <article
                className="rf-final-card"
                key={h.id_entrega}
              >

                <div className="rf-final-heading">
                  <div>
                    <small>
                      ENTREGA #{h.id_entrega}
                    </small>

                    <h3>{h.nombre_objeto}</h3>
                  </div>

                  <span className="rf-final-chip">
                    ✓ Entregado
                  </span>
                </div>

                <div className="rf-final-grid">
                  <div>
                    <small>Entregado por</small>
                    <strong>
                      {h.nombre_administrador}
                    </strong>
                    <p>{h.correo_administrador}</p>
                  </div>

                  <div>
                    <small>Recibido por</small>
                    <strong>{h.nombre_estudiante}</strong>
                    <p>{h.correo_estudiante}</p>
                  </div>

                  <div>
                    <small>Fecha de entrega</small>
                    <strong>
                      {fecha(h.fecha_entrega)}
                    </strong>
                  </div>

                  <div>
                    <small>ID del objeto</small>
                    <strong>#{h.id_objeto}</strong>
                  </div>
                </div>

                {admin && h.observaciones && (
                  <div className="rf-final-subcard">
                    <strong>Observaciones</strong>
                    <p>{h.observaciones}</p>
                  </div>
                )}

              </article>
            ))}

            {!ocupado && entregas.length === 0 && (
              <div className="rf-final-empty">
                No hay entregas registradas.
              </div>
            )}

          </div>
        )}

        {/* ===================================
            PERFIL
        =================================== */}

        {pantalla === "perfil" && (
          <div className="rf-final-space">
            <h2>Mi perfil</h2>

            <form
              className="rf-final-card rf-final-form"
              onSubmit={guardarPerfil}
            >
              <Campo nombre="Nombre completo" obligatorio>
                <input
                  required
                  placeholder="Ej. Ana Pérez"
                  value={nombrePerfil}
                  onChange={e =>
                    setNombrePerfil(e.target.value)
                  }
                />
              </Campo>

              <Campo nombre="Correo institucional" obligatorio>
                <input
                  type="email"
                  required
                  placeholder="nombre@universidad.edu"
                  value={correoPerfil}
                  onChange={e =>
                    setCorreoPerfil(e.target.value)
                  }
                />
              </Campo>

              <button
                className="rf-primary rf-inline"
                disabled={ocupado}
              >
                Guardar cambios
              </button>
            </form>
          </div>
        )}

        {ocupado && (
          <p className="rf-muted">
            Cargando...
          </p>
        )}

      </main>
    </div>
  );
}
