
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent
} from "react";

import "./sprintFinal.css";

const API = "http://localhost:3000/api";

const CATEGORIAS = [
  "ElectrÃ³nica",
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
  rol: "estudiante" | "administrador";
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

type ResultadoIA = {
  nivel: string;
  resumen: string;
  coincidencias: string[];
  diferencias: string[];
  ambiguedades: string[];
};

type Solicitud = {
  id_solicitud: number;
  id_objeto: number;
  objeto_titulo: string;
  categoria: string;
  estado_verificacion: string;
  marca_declarada: string;
  color_declarado: string;
  tipo_conexion_declarado: string;
  lugar_perdida: string;
  fecha_perdida: string;
  descripcion_propiedad: string;
  estudiante_nombre?: string;
  estudiante_correo?: string;
  resultado_ia?: ResultadoIA | null;
  tiene_imagen?: boolean;
  entrevista_fecha?: string | null;
};

type Pantalla =
  | "inicio"
  | "catalogo"
  | "objeto"
  | "mis-solicitudes"
  | "solicitudes"
  | "perfil";

const OBJETO_VACIO = {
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

const SOLICITUD_VACIA = {
  marca_declarada: "",
  color_declarado: "",
  tipo_conexion_declarado: "",
  descripcion_propiedad: "",
  lugar_perdida: "",
  fecha_perdida: ""
};

// ClasificaciÃ³n inmediata para nombres comunes.
// Funciona aun cuando Ollama estÃ© apagado.
// La IA puede perfeccionarla despuÃ©s.
function categoriaLocal(texto: string) {
  const s = texto.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (/carg|celul|telefon|laptop|comput|audif|usb|tablet|mouse|teclad|adaptador|powerbank|parlante/.test(s))
    return "ElectrÃ³nica";

  if (/carnet|cedul|licenc|pasaport|credencial|document|tarjeta/.test(s))
    return "Documentos";

  if (/mochila|bolso|billetera|cartera|reloj|pulsera|lentes|gafas/.test(s))
    return "Accesorios";

  if (/polera|camisa|chompa|chaqueta|gorra|abrigo|pantalon|zapato/.test(s))
    return "Ropa";

  if (/libro|cuaderno|agenda|manual|texto/.test(s))
    return "Libros";

  if (/llave|llavero/.test(s))
    return "Llaves";

  return "Otros";
}

function fechaParaInput(fecha?: string) {
  return fecha ? String(fecha).slice(0, 10) : "";
}

function App() {
  const [token, setToken] = useState(
    localStorage.getItem("refind_token") || ""
  );

  const [usuario, setUsuario] =
    useState<Usuario | null>(null);

  const [recuperando, setRecuperando] = useState(
    Boolean(token)
  );

  const [registro, setRegistro] = useState(false);
  const [pantalla, setPantalla] =
    useState<Pantalla>("inicio");

  const [objetos, setObjetos] =
    useState<Objeto[]>([]);

  const [solicitudes, setSolicitudes] =
    useState<Solicitud[]>([]);

  const [seleccionado, setSeleccionado] =
    useState<Objeto | null>(null);

  const [editando, setEditando] =
    useState<Objeto | null>(null);

  const [formObjeto, setFormObjeto] =
    useState({ ...OBJETO_VACIO });

  const [formSolicitud, setFormSolicitud] =
    useState({ ...SOLICITUD_VACIA });

  const [foto, setFoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");

  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("");

  const [nombrePerfil, setNombrePerfil] = useState("");
  const [correoPerfil, setCorreoPerfil] = useState("");

  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [analizando, setAnalizando] = useState(false);
  const [advertencias, setAdvertencias] =
    useState<string[]>([]);

  const [entrevista, setEntrevista] = useState("");
  const [observacion, setObservacion] = useState("");

  const fotoInput = useRef<HTMLInputElement>(null);

  const admin = usuario?.rol === "administrador";

  const objetoAbierto = pantalla === "objeto";

  // Cuando cambia la fotografÃ­a, creamos
  // una vista previa temporal.
  useEffect(() => {
    if (!foto) {
      setPreview("");
      return;
    }

    const url = URL.createObjectURL(foto);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [foto]);

  // =====================================
  // COMUNICACIÃ“N HTTP
  // =====================================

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
        "No hay conexiÃ³n con el backend de ReFind"
      );
    }

    const datos = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(
        datos.mensaje || "No se pudo completar la operaciÃ³n"
      );
    }

    return datos;
  }

  function limpiar() {
    setError("");
    setMensaje("");
  }

  function navegar(p: Pantalla) {
    limpiar();
    setPantalla(p);
    window.scrollTo(0, 0);
  }

  // =====================================
  // RECUPERAR SESIÃ“N
  // =====================================

  useEffect(() => {
    if (!token) {
      setRecuperando(false);
      return;
    }

    let vigente = true;

    async function recuperar() {
      try {
        const r = await api("/users/me");

        if (!vigente) return;

        setUsuario(r.usuario);
        setNombrePerfil(r.usuario.nombre);
        setCorreoPerfil(r.usuario.correo);

      } catch {
        if (!vigente) return;
        localStorage.removeItem("refind_token");
        setToken("");
        setUsuario(null);
      } finally {
        if (vigente) setRecuperando(false);
      }
    }

    recuperar();

    return () => { vigente = false; };
  }, [token]);

  // =====================================
  // AUTENTICACIÃ“N
  // =====================================

  async function autenticar(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    limpiar();

    const d = new FormData(e.currentTarget);
    const correo = String(d.get("correo") || "")
      .trim().toLowerCase();

    if (!/^[^\s@]+@universidad\.edu$/.test(correo)) {
      setError(
        "Debes utilizar un correo @universidad.edu"
      );
      return;
    }

    const password = String(d.get("password") || "");

    if (
      registro &&
      password !== String(d.get("confirmar") || "")
    ) {
      setError("Las contraseÃ±as no coinciden");
      return;
    }

    setOcupado(true);

    try {
      if (registro) {
        await api("/auth/register", {
          method: "POST",
          body: JSON.stringify({
            nombre: String(d.get("nombre") || ""),
            correo,
            password
          })
        });

        setRegistro(false);
        setMensaje(
          "Cuenta creada. Ahora inicia sesiÃ³n."
        );
      } else {
        const r = await api("/auth/login", {
          method: "POST",
          body: JSON.stringify({ correo, password })
        });

        localStorage.setItem(
          "refind_token", r.token
        );

        setUsuario(r.usuario);
        setToken(r.token);
        setNombrePerfil(r.usuario.nombre);
        setCorreoPerfil(r.usuario.correo);
        setPantalla("inicio");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  function salir() {
    localStorage.removeItem("refind_token");
    setToken("");
    setUsuario(null);
    setObjetos([]);
    setSolicitudes([]);
    setPantalla("inicio");
    setRegistro(false);
    limpiar();
  }

  // =====================================
  // OBJETOS
  // =====================================

  async function cargarObjetos(
    buscar = "",
    cat = ""
  ) {
    limpiar();
    setOcupado(true);

    try {
      const q = new URLSearchParams();

      if (buscar) q.set("busqueda", buscar);
      if (cat) q.set("categoria", cat);

      const r = await api(
        "/objetos?" + q.toString()
      );

      setObjetos(r.objetos);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function abrirCatalogo() {
    navegar("catalogo");
    await cargarObjetos(busqueda, categoria);
  }

  function actualizarTitulo(titulo: string) {
    setFormObjeto(anterior => ({
      ...anterior,
      titulo,
      categoria: categoriaLocal(titulo)
    }));
  }

  function actualizarBusqueda(texto: string) {
    setBusqueda(texto);

    // CategorÃ­a inmediata, sin pedir IA
    // por cada tecla.
    setCategoria(
      texto.trim()
        ? categoriaLocal(texto)
        : ""
    );
  }

  function nuevoObjeto() {
    setEditando(null);
    setSeleccionado(null);
    setFormObjeto({ ...OBJETO_VACIO });
    setFoto(null);
    setAdvertencias([]);
    navegar("objeto");
  }

  function editarObjeto(o: Objeto) {
    setSeleccionado(null);
    setEditando(o);

    setFormObjeto({
      titulo: o.titulo,
      categoria: o.categoria,
      descripcion: o.descripcion || "",
      marca: o.marca || "",
      color: o.color || "",
      tipo_conexion: o.tipo_conexion || "",
      caracteristicas_privadas:
        o.caracteristicas_privadas || "",
      lugar: o.lugar || "",
      fecha_evento: fechaParaInput(o.fecha_evento)
    });

    setFoto(null);
    setAdvertencias([]);
    navegar("objeto");
  }

  function describirObjeto(o: Objeto) {
    setSeleccionado(o);
    setEditando(null);
    setFormSolicitud({ ...SOLICITUD_VACIA });
    setFoto(null);
    setAdvertencias([]);
    navegar("objeto");
  }

  // =====================================
  // IA: SUGERIR DATOS
  // =====================================

  async function sugerirConIA(
    imagenElegida?: File | null,
    textoElegido?: string
  ) {
    const archivo =
      imagenElegida === undefined
        ? foto : imagenElegida;

    const titulo = admin
      ? formObjeto.titulo
      : (seleccionado?.titulo || busqueda);

    const descripcion = admin
      ? formObjeto.descripcion
      : formSolicitud.descripcion_propiedad;

    if (
      !archivo &&
      !(textoElegido ?? titulo).trim() &&
      !descripcion.trim()
    ) return;

    setAnalizando(true);
    setAdvertencias([]);
    setError("");

    try {
      const datos = new FormData();

      datos.append(
        "titulo", textoElegido ?? titulo
      );

      datos.append("descripcion", descripcion);

      if (archivo) datos.append("imagen", archivo);

      const r = await api("/ia/sugerir", {
        method: "POST",
        body: datos
      });

      const s = r.sugerencias;

      if (admin) {
        setFormObjeto(anterior => ({
          ...anterior,
          titulo: s.titulo || anterior.titulo,
          categoria: s.categoria || anterior.categoria,
          descripcion:
            s.descripcion || anterior.descripcion,
          marca: s.marca || anterior.marca,
          color: s.color || anterior.color,
          tipo_conexion:
            s.tipo_conexion || anterior.tipo_conexion,
          caracteristicas_privadas:
            s.caracteristicas_privadas ||
            anterior.caracteristicas_privadas
        }));
      } else {
        setFormSolicitud(anterior => ({
          ...anterior,
          descripcion_propiedad:
            s.descripcion ||
            anterior.descripcion_propiedad,
          marca_declarada:
            s.marca || anterior.marca_declarada,
          color_declarado:
            s.color || anterior.color_declarado,
          tipo_conexion_declarado:
            s.tipo_conexion ||
            anterior.tipo_conexion_declarado
        }));
      }

      setAdvertencias(s.advertencias || []);

      setMensaje(
        "La IA preparÃ³ sugerencias. " +
        "RevÃ­salas antes de guardar."
      );

    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAnalizando(false);
    }
  }

  async function cambiarFoto(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const archivo = e.target.files?.[0] || null;

    if (
      archivo &&
      (
        archivo.size > 5 * 1024 * 1024 ||
        !["image/jpeg","image/png","image/webp"]
          .includes(archivo.type)
      )
    ) {
      setError(
        "Elige una imagen JPG, PNG o WEBP menor a 5 MB"
      );
      return;
    }

    setFoto(archivo);

    // Analizamos automÃ¡ticamente la imagen
    // en cuanto se selecciona.
    if (archivo) {
      await sugerirConIA(archivo);
    }
  }

  // =====================================
  // ADMIN: GUARDAR O EDITAR
  // =====================================

  async function guardarObjeto(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    limpiar();
    setOcupado(true);

    try {
      const datos = new FormData();

      Object.entries(formObjeto).forEach(
        ([clave, valor]) => {
          datos.append(clave, valor);
        }
      );

      if (foto) datos.append("imagen", foto);

      await api(
        editando
          ? `/objetos/${editando.id_objeto}`
          : "/objetos",
        {
          method: editando ? "PUT" : "POST",
          body: datos
        }
      );

      setFoto(null);
      setEditando(null);
      setPantalla("catalogo");
      await cargarObjetos();

      setMensaje(
        "Objeto guardado correctamente"
      );

    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function eliminarObjeto(o: Objeto) {
    if (!window.confirm(
      `Â¿Eliminar ${o.titulo}?`
    )) return;

    try {
      await api(`/objetos/${o.id_objeto}`, {
        method: "DELETE"
      });

      await cargarObjetos();
      setMensaje("Objeto eliminado");

    } catch (e) {
      setError((e as Error).message);
    }
  }

  // =====================================
  // ESTUDIANTE: ENVIAR DESCRIPCIÃ“N
  // =====================================

  async function enviarDescripcion(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!seleccionado) return;

    limpiar();
    setOcupado(true);

    try {
      const datos = new FormData();

      datos.append(
        "id_objeto",
        String(seleccionado.id_objeto)
      );

      Object.entries(formSolicitud).forEach(
        ([clave, valor]) => {
          datos.append(clave, valor);
        }
      );

      if (foto) datos.append("imagen", foto);

      const r = await api("/solicitudes", {
        method: "POST",
        body: datos
      });

      setFoto(null);
      setPantalla("mis-solicitudes");
      await cargarSolicitudes(false);

      setMensaje(
        r.aviso_ia ||
        "DescripciÃ³n enviada. Consulta su estado."
      );

    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  // =====================================
  // CONSULTAR SOLICITUDES
  // =====================================

  async function cargarSolicitudes(
    esAdmin: boolean
  ) {
    limpiar();
    setOcupado(true);

    try {
      const ruta = esAdmin
        ? "/solicitudes"
        : "/solicitudes/mis-solicitudes";

      const r = await api(ruta);
      setSolicitudes(r.solicitudes);

    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function abrirSolicitudes(
    esAdmin: boolean
  ) {
    navegar(
      esAdmin ? "solicitudes" : "mis-solicitudes"
    );
    await cargarSolicitudes(esAdmin);
  }

  async function reintentarIA(id: number) {
    limpiar();
    setOcupado(true);

    try {
      await api(`/solicitudes/${id}/comparar`, {
        method: "POST"
      });

      await cargarSolicitudes(true);
      setMensaje("ComparaciÃ³n actualizada");

    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function verificar(
    id: number,
    accion: string
  ) {
    limpiar();
    setOcupado(true);

    try {
      await api(`/solicitudes/${id}/verificar`, {
        method: "PATCH",
        body: JSON.stringify({
          accion,
          entrevista_fecha: entrevista
            ? new Date(entrevista).toISOString()
            : null,
          observacion
        })
      });

      setEntrevista("");
      setObservacion("");

      await cargarSolicitudes(true);
      setMensaje("Caso actualizado");

    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  // =====================================
  // PERFIL
  // =====================================

  async function guardarPerfil(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    limpiar();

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
      setError((e as Error).message);
    }
  }

  const activos = useMemo(
    () => objetos.filter(
      o => o.estado === "activo"
    ).length,
    [objetos]
  );

  const avisos = (
    <>
      {error && (
        <div className="rf-alert rf-error">
          <span>âš </span> {error}
        </div>
      )}

      {mensaje && (
        <div className="rf-alert rf-success">
          <span>âœ“</span> {mensaje}
        </div>
      )}
    </>
  );

  // =====================================
  // INICIO / REGISTRO
  // =====================================

  if (recuperando) {
    return (
      <div className="rf-loading">
        <div className="rf-spinner" />
        <h2>Preparando ReFind...</h2>
      </div>
    );
  }

  if (!usuario) {
    return (
      <div className="rf-auth">

        <section className="rf-auth-hero">
          <div className="rf-brand">
            <span className="rf-brand-icon">R</span>
            ReFind
          </div>

          <div>
            <div className="rf-kicker">
              SISTEMA UNIVERSITARIO
            </div>

            <h1>
              Cada objeto<br />
              tiene dueÃ±o.
            </h1>

            <p>
              Una forma mÃ¡s inteligente de recuperar
              lo que perdiste, con privacidad y
              verificaciÃ³n administrativa.
            </p>

            <div className="rf-auth-features">
              <span>âœ¦ IA multimodal</span>
              <span>â—ˆ Descripciones privadas</span>
              <span>âœ“ VerificaciÃ³n segura</span>
            </div>
          </div>

          <small>
            ReFind Â· Plataforma de objetos encontrados
          </small>
        </section>

        <section className="rf-auth-right">
          <div className="rf-auth-card">
            <span className="rf-eyebrow">
              BIENVENIDO A REFIND
            </span>

            <h2>
              {registro
                ? "Crear cuenta"
                : "Iniciar sesiÃ³n"}
            </h2>

            <p className="rf-muted">
              Ingresa con tu correo institucional.
            </p>

            {avisos}

            <form
              className="rf-form"
              onSubmit={autenticar}
            >
              {registro && (
                <>
                  <label>Nombre completo</label>
                  <input
                    name="nombre"
                    required
                    maxLength={100}
                    placeholder="Tu nombre"
                  />
                </>
              )}

              <label>Correo universitario</label>
              <input
                name="correo"
                type="email"
                required
                placeholder="nombre@universidad.edu"
                pattern="^[^@\s]+@universidad\.edu$"
                title="Solo @universidad.edu"
              />

              <label>ContraseÃ±a</label>
              <input
                name="password"
                type="password"
                minLength={registro ? 8 : 1}
                required
                placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
              />

              {registro && (
                <>
                  <label>Confirmar contraseÃ±a</label>
                  <input
                    name="confirmar"
                    type="password"
                    required
                  />
                </>
              )}

              <button
                className="rf-primary"
                disabled={ocupado}
              >
                {ocupado
                  ? "Procesando..."
                  : registro
                    ? "Crear mi cuenta"
                    : "Ingresar a ReFind"}
              </button>
            </form>

            <button
              className="rf-link-button"
              onClick={() => {
                limpiar();
                setRegistro(!registro);
              }}
            >
              {registro
                ? "Ya tengo una cuenta"
                : "Â¿No tienes cuenta? RegÃ­strate"}
            </button>
          </div>
        </section>
      </div>
    );
  }

  // =====================================
  // INTERFAZ PRINCIPAL
  // =====================================

  return (
    <div className="rf-layout">

      <aside className="rf-sidebar">

        <div className="rf-brand">
          <span className="rf-brand-icon">R</span>
          ReFind
        </div>

        <div className="rf-side-label">
          NAVEGACIÃ“N
        </div>

        <button
          className={
            pantalla === "inicio" ? "rf-active" : ""
          }
          onClick={() => navegar("inicio")}
        >
          â—« <span>Dashboard</span>
        </button>

        <button
          className={
            pantalla === "catalogo" ? "rf-active" : ""
          }
          onClick={abrirCatalogo}
        >
          â—ˆ <span>
            {admin
              ? "Gestionar objetos"
              : "Buscar mi objeto"}
          </span>
        </button>

        {admin ? (
          <>
            <button
              className={
                objetoAbierto ? "rf-active" : ""
              }
              onClick={nuevoObjeto}
            >
              ï¼‹ <span>Registrar objeto</span>
            </button>

            <button
              className={
                pantalla === "solicitudes"
                  ? "rf-active"
                  : ""
              }
              onClick={() => abrirSolicitudes(true)}
            >
              â—Ž <span>Solicitudes y entrevistas</span>
            </button>
          </>
        ) : (
          <button
            className={
              pantalla === "mis-solicitudes"
                ? "rf-active"
                : ""
            }
            onClick={() => abrirSolicitudes(false)}
          >
            â—Ž <span>Mis descripciones</span>
          </button>
        )}

        <button
          className={
            pantalla === "perfil"
              ? "rf-active"
              : ""
          }
          onClick={() => navegar("perfil")}
        >
          â—‰ <span>Mi perfil</span>
        </button>

        <div className="rf-sidebar-bottom">
          <div className="rf-account">
            <span className="rf-avatar">
              {usuario.nombre[0]?.toUpperCase()}
            </span>

            <div>
              <strong>{usuario.nombre}</strong>
              <small>{usuario.rol}</small>
            </div>
          </div>

          <button onClick={salir}>
            â†ª <span>Cerrar sesiÃ³n</span>
          </button>
        </div>

      </aside>

      <main className="rf-main">

        <header className="rf-topbar">
          <div>
            <span className="rf-eyebrow">
              REFIND / SPRINT FINAL
            </span>
            <h1>
              {pantalla === "inicio"
                ? "Dashboard"
                : pantalla === "catalogo"
                  ? admin
                    ? "Objetos registrados"
                    : "Buscar objetos"
                  : pantalla === "objeto"
                    ? admin
                      ? editando
                        ? "Editar objeto"
                        : "Registrar objeto"
                      : "Describir mi objeto"
                    : pantalla === "perfil"
                      ? "Mi perfil"
                      : "Solicitudes"}
            </h1>
          </div>

          <div className="rf-top-user">
            <span className="rf-role">
              {admin
                ? "Administrador"
                : "Estudiante"}
            </span>

            <span className="rf-avatar">
              {usuario.nombre[0]?.toUpperCase()}
            </span>
          </div>
        </header>

        {avisos}

        {/* DASHBOARD */}

        {pantalla === "inicio" && (
          <>
            <section className="rf-welcome">
              <div>
                <span className="rf-kicker">
                  {admin
                    ? "CENTRO DE ADMINISTRACIÃ“N"
                    : "TU ESPACIO UNIVERSITARIO"}
                </span>

                <h2>
                  Â¡Hola, {usuario.nombre.split(" ")[0]}!
                </h2>

                <p>
                  {admin
                    ? "Registra objetos, utiliza la IA y revisa solicitudes de devoluciÃ³n."
                    : "Explora los objetos disponibles y describe lo que perdiste."}
                </p>

                <button
                  className="rf-white-button"
                  onClick={
                    admin
                      ? nuevoObjeto
                      : abrirCatalogo
                  }
                >
                  {admin
                    ? "ï¼‹ Registrar objeto"
                    : "âŒ• Buscar mi objeto"}
                </button>
              </div>

              <div className="rf-welcome-art">
                âœ¦
              </div>
            </section>

            <div className="rf-stats">
              <div className="rf-stat">
                <span>IA DISPONIBLE</span>
                <strong>Qwen3-VL</strong>
                <small>ImÃ¡genes y texto</small>
              </div>

              <div className="rf-stat">
                <span>TU ROL</span>
                <strong>
                  {admin ? "Admin" : "Estudiante"}
                </strong>
                <small>{activos} objetos cargados</small>
              </div>

              <div className="rf-stat">
                <span>PRIVACIDAD</span>
                <strong>Activa</strong>
                <small>Datos separados por rol</small>
              </div>
            </div>

            <div className="rf-section-title">
              <h2>Accesos rÃ¡pidos</h2>
            </div>

            <div className="rf-quick-grid">
              <button
                className="rf-quick"
                onClick={abrirCatalogo}
              >
                <span className="rf-quick-icon">âŒ•</span>
                <strong>
                  {admin
                    ? "Gestionar objetos"
                    : "Explorar objetos"}
                </strong>
                <small>
                  Consulta la informaciÃ³n disponible
                </small>
              </button>

              <button
                className="rf-quick"
                onClick={
                  admin
                    ? nuevoObjeto
                    : () => abrirSolicitudes(false)
                }
              >
                <span className="rf-quick-icon">âœ¦</span>
                <strong>
                  {admin
                    ? "Registrar con IA"
                    : "Mis descripciones"}
                </strong>
                <small>
                  {admin
                    ? "ClasificaciÃ³n automÃ¡tica"
                    : "Seguimiento privado"}
                </small>
              </button>

              <button
                className="rf-quick"
                onClick={() => {
                  if (admin) {
                    abrirSolicitudes(true);
                  } else {
                    navegar("perfil");
                  }
                }}
              >
                <span className="rf-quick-icon">âœ“</span>
                <strong>
                  {admin
                    ? "Revisar coincidencias"
                    : "Actualizar perfil"}
                </strong>
                <small>
                  {admin
                    ? "Entrevistas y verificaciÃ³n"
                    : "Datos institucionales"}
                </small>
              </button>
            </div>
          </>
        )}

        {/* CATÃLOGO */}

        {pantalla === "catalogo" && (
          <>
            <div className="rf-section-intro">
              <p>
                {admin
                  ? "Consulta y edita objetos bajo custodia administrativa."
                  : "Solo verÃ¡s nombres generales y categorÃ­as. Las caracterÃ­sticas privadas permanecen protegidas."}
              </p>

              {admin && (
                <button
                  className="rf-primary rf-inline"
                  onClick={nuevoObjeto}
                >
                  ï¼‹ Registrar objeto
                </button>
              )}
            </div>

            <form
              className="rf-search"
              onSubmit={e => {
                e.preventDefault();
                cargarObjetos(busqueda, categoria);
              }}
            >
              <div className="rf-search-field">
                <label>Â¿QuÃ© objeto buscas?</label>
                <input
                  value={busqueda}
                  onChange={e =>
                    actualizarBusqueda(e.target.value)
                  }
                  placeholder="Ej. Cargador"
                />
              </div>

              <div className="rf-search-field">
                <label>CategorÃ­a sugerida</label>
                <select
                  value={categoria}
                  onChange={e => setCategoria(e.target.value)}
                >
                  <option value="">Todas</option>

                  {CATEGORIAS.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <button className="rf-primary">
                Buscar
              </button>
            </form>

            <div className="rf-section-title">
              <h2>Objetos disponibles</h2>
              <span>
                {objetos.length} registros
              </span>
            </div>

            <div className="rf-objects">
              {objetos.map(o => (
                <article
                  className="rf-object-card"
                  key={o.id_objeto}
                >
                  <div className="rf-object-symbol">
                    {o.categoria === "ElectrÃ³nica"
                      ? "âŒ"
                      : o.categoria === "Libros"
                        ? "â–¤"
                        : o.categoria === "Llaves"
                          ? "âš¿"
                          : "â—ˆ"}
                  </div>

                  <span className="rf-chip">
                    {o.categoria}
                  </span>

                  <h3>{o.titulo}</h3>

                  <p>
                    {admin
                      ? `Estado: ${o.estado}`
                      : "Objeto bajo custodia administrativa"}
                  </p>

                  {admin ? (
                    <button
                      className="rf-secondary"
                      onClick={() => editarObjeto(o)}
                    >
                      âœŽ Editar publicaciÃ³n
                    </button>
                  ) : (
                    <button
                      className="rf-primary"
                      onClick={() => describirObjeto(o)}
                    >
                      Describir mi objeto
                    </button>
                  )}

                  {admin && (
                    <button
                      className="rf-danger-link"
                      onClick={() => eliminarObjeto(o)}
                    >
                      Eliminar
                    </button>
                  )}
                </article>
              ))}
            </div>

            {!ocupado && objetos.length === 0 && (
              <div className="rf-empty">
                <span>âŒ•</span>
                <h3>No encontramos registros</h3>
                <p>Prueba con otra bÃºsqueda o categorÃ­a.</p>
              </div>
            )}
          </>
        )}

        {/* REGISTRAR / EDITAR / DESCRIBIR */}

        {pantalla === "objeto" && (
          <div className="rf-form-layout">
            <section className="rf-panel">

              <div className="rf-panel-heading">
                <span className="rf-chip">
                  {admin
                    ? "REGISTRO PRIVADO"
                    : "DESCRIPCIÃ“N PRIVADA"}
                </span>

                <h2>
                  {admin
                    ? editando
                      ? `Editar ${editando.titulo}`
                      : "Nuevo objeto"
                    : seleccionado?.titulo}
                </h2>

                <p>
                  {admin
                    ? "Los detalles de este formulario solo son visibles para administradores."
                    : "Completa lo que recuerdas del objeto. No verÃ¡s las caracterÃ­sticas registradas por administraciÃ³n."}
                </p>
              </div>

              <form
                className="rf-form rf-smart-form"
                onSubmit={
                  admin
                    ? guardarObjeto
                    : enviarDescripcion
                }
              >

                {admin && (
                  <>
                    <label>Nombre general del objeto</label>
                    <input
                      required
                      minLength={3}
                      maxLength={120}
                      value={formObjeto.titulo}
                      placeholder="Ej. Cargador"
                      onChange={e =>
                        actualizarTitulo(e.target.value)
                      }
                      onBlur={() => {
                        if (formObjeto.titulo.trim()) {
                          sugerirConIA(
                            null,
                            formObjeto.titulo
                          );
                        }
                      }}
                    />

                    <label>CategorÃ­a automÃ¡tica</label>
                    <select
                      value={formObjeto.categoria}
                      onChange={e => setFormObjeto({
                        ...formObjeto,
                        categoria: e.target.value
                      })}
                    >
                      {CATEGORIAS.map(c => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </>
                )}

                <label>
                  FotografÃ­a del objeto
                  {!admin && " (opcional)"}
                </label>

                <div
                  className="rf-upload"
                  onClick={() =>
                    fotoInput.current?.click()
                  }
                >
                  {preview ? (
                    <img
                      src={preview}
                      alt="Vista previa de la fotografÃ­a"
                    />
                  ) : (
                    <>
                      <span className="rf-upload-icon">
                        â—‰
                      </span>
                      <strong>
                        Haz clic para subir una imagen
                      </strong>
                      <small>
                        JPG, PNG o WEBP Â· MÃ¡ximo 5 MB
                      </small>
                    </>
                  )}
                </div>

                <input
                  ref={fotoInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={cambiarFoto}
                  style={{ display: "none" }}
                />

                {editando?.tiene_imagen && !foto && (
                  <p className="rf-muted">
                    La fotografÃ­a anterior se conservarÃ¡
                    si no subes otra.
                  </p>
                )}

                <div className="rf-ai-banner">
                  <div className="rf-ai-symbol">âœ¦</div>

                  <div>
                    <strong>
                      Asistente inteligente
                    </strong>
                    <p>
                      Analiza la foto, corrige textos
                      y sugiere una descripciÃ³n.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="rf-secondary"
                    disabled={analizando}
                    onClick={() => sugerirConIA()}
                  >
                    {analizando
                      ? "Analizando..."
                      : "Usar IA"}
                  </button>
                </div>

                {advertencias.length > 0 && (
                  <div className="rf-warnings">
                    <strong>
                      Detalles que debes revisar
                    </strong>

                    {advertencias.map((a, i) => (
                      <p key={i}>â€¢ {a}</p>
                    ))}
                  </div>
                )}

                {admin ? (
                  <>
                    <label>DescripciÃ³n privada</label>
                    <textarea
                      rows={4}
                      required
                      minLength={3}
                      maxLength={2000}
                      value={formObjeto.descripcion}
                      onChange={e => setFormObjeto({
                        ...formObjeto,
                        descripcion: e.target.value
                      })}
                    />

                    <div className="rf-two-columns">
                      <div>
                        <label>Marca</label>
                        <input
                          value={formObjeto.marca}
                          onChange={e => setFormObjeto({
                            ...formObjeto,
                            marca: e.target.value
                          })}
                        />
                      </div>

                      <div>
                        <label>Color</label>
                        <input
                          value={formObjeto.color}
                          onChange={e => setFormObjeto({
                            ...formObjeto,
                            color: e.target.value
                          })}
                        />
                      </div>
                    </div>

                    <label>Tipo o detalle tÃ©cnico</label>
                    <input
                      value={formObjeto.tipo_conexion}
                      onChange={e => setFormObjeto({
                        ...formObjeto,
                        tipo_conexion: e.target.value
                      })}
                      placeholder="Ej. USB-C"
                    />

                    <label>SeÃ±ales particulares</label>
                    <textarea
                      rows={3}
                      required
                      minLength={3}
                      maxLength={2000}
                      value={
                        formObjeto.caracteristicas_privadas
                      }
                      onChange={e => setFormObjeto({
                        ...formObjeto,
                        caracteristicas_privadas:
                          e.target.value
                      })}
                      placeholder="Rayones, marcas, accesorios..."
                    />

                    <label>Lugar del hallazgo</label>
                    <input
                      required
                      value={formObjeto.lugar}
                      onChange={e => setFormObjeto({
                        ...formObjeto,
                        lugar: e.target.value
                      })}
                    />

                    <label>Fecha del hallazgo</label>
                    <input
                      required
                      type="date"
                      value={formObjeto.fecha_evento}
                      onChange={e => setFormObjeto({
                        ...formObjeto,
                        fecha_evento: e.target.value
                      })}
                    />

                    <button
                      className="rf-primary"
                      disabled={ocupado || analizando}
                    >
                      {editando
                        ? "Guardar cambios"
                        : "Registrar objeto"}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="rf-two-columns">
                      <div>
                        <label>Marca que recuerdas</label>
                        <input
                          value={
                            formSolicitud.marca_declarada
                          }
                          onChange={e => setFormSolicitud({
                            ...formSolicitud,
                            marca_declarada: e.target.value
                          })}
                        />
                      </div>

                      <div>
                        <label>Color</label>
                        <input
                          value={
                            formSolicitud.color_declarado
                          }
                          onChange={e => setFormSolicitud({
                            ...formSolicitud,
                            color_declarado: e.target.value
                          })}
                        />
                      </div>
                    </div>

                    <label>Tipo o detalle tÃ©cnico</label>
                    <input
                      value={
                        formSolicitud.tipo_conexion_declarado
                      }
                      onChange={e => setFormSolicitud({
                        ...formSolicitud,
                        tipo_conexion_declarado:
                          e.target.value
                      })}
                    />

                    <label>DescripciÃ³n de tu objeto</label>
                    <textarea
                      required
                      rows={4}
                      minLength={15}
                      maxLength={2000}
                      value={
                        formSolicitud.descripcion_propiedad
                      }
                      onChange={e => setFormSolicitud({
                        ...formSolicitud,
                        descripcion_propiedad:
                          e.target.value
                      })}
                      placeholder="Describe detalles que recuerdes..."
                    />

                    <label>
                      Â¿DÃ³nde crees que lo perdiste?
                    </label>
                    <input
                      value={formSolicitud.lugar_perdida}
                      onChange={e => setFormSolicitud({
                        ...formSolicitud,
                        lugar_perdida: e.target.value
                      })}
                      placeholder="Lugar aproximado"
                    />

                    <label>Fecha aproximada de pÃ©rdida</label>
                    <input
                      required
                      type="date"
                      value={formSolicitud.fecha_perdida}
                      onChange={e => setFormSolicitud({
                        ...formSolicitud,
                        fecha_perdida: e.target.value
                      })}
                    />

                    <button
                      className="rf-primary"
                      disabled={ocupado || analizando}
                    >
                      Enviar y comparar con IA
                    </button>
                  </>
                )}

              </form>

            </section>

            <aside className="rf-info-panel">
              <div className="rf-info-icon">âœ¦</div>

              <h3>
                Inteligencia artificial
              </h3>

              <p>
                ReFind utiliza Qwen3-VL para interpretar
                fotografÃ­as y descripciones.
              </p>

              <div className="rf-info-step">
                <span>01</span>
                <p>Escribe el nombre o la descripciÃ³n.</p>
              </div>

              <div className="rf-info-step">
                <span>02</span>
                <p>Sube una fotografÃ­a para recibir sugerencias.</p>
              </div>

              <div className="rf-info-step">
                <span>03</span>
                <p>Revisa las correcciones antes de guardar.</p>
              </div>

              <div className="rf-info-note">
                La IA puede cometer errores.
                Verifica siempre sus sugerencias.
              </div>
            </aside>
          </div>
        )}

        {/* SOLICITUDES */}

        {(pantalla === "solicitudes" ||
          pantalla === "mis-solicitudes") && (
          <>
            <div className="rf-section-intro">
              <p>
                {admin
                  ? "Consulta coincidencias, programa entrevistas y registra decisiones verificadas."
                  : "Consulta el estado de las descripciones que enviaste."}
              </p>

              <button
                className="rf-secondary"
                onClick={() => cargarSolicitudes(
                  Boolean(admin)
                )}
              >
                â†» Actualizar
              </button>
            </div>

            <div className="rf-request-list">
              {solicitudes.map(s => (
                <article
                  className="rf-request"
                  key={s.id_solicitud}
                >
                  <div className="rf-request-header">
                    <div>
                      <span className="rf-eyebrow">
                        CASO #{s.id_solicitud}
                      </span>
                      <h3>{s.objeto_titulo}</h3>
                      <small>{s.categoria}</small>
                    </div>

                    <span className="rf-status">
                      {s.estado_verificacion
                        .replaceAll("_", " ")}
                    </span>
                  </div>

                  {admin && (
                    <p>
                      <strong>Estudiante:</strong>{" "}
                      {s.estudiante_nombre} â€”{" "}
                      {s.estudiante_correo}
                    </p>
                  )}

                  <div className="rf-request-details">
                    <p><strong>Marca:</strong> {s.marca_declarada || "No indicada"}</p>
                    <p><strong>Color:</strong> {s.color_declarado || "No indicado"}</p>
                    <p><strong>Tipo:</strong> {s.tipo_conexion_declarado || "No indicado"}</p>
                    <p><strong>Lugar:</strong> {s.lugar_perdida || "No indicado"}</p>
                    <p><strong>Fecha:</strong> {fechaParaInput(s.fecha_perdida)}</p>
                  </div>

                  <p>
                    <strong>DescripciÃ³n:</strong>{" "}
                    {s.descripcion_propiedad}
                  </p>

                  {admin && s.resultado_ia && (
                    <div className="rf-ai-result">
                      <span className="rf-eyebrow">
                        RESULTADO PRIVADO DE IA
                      </span>

                      <h4>
                        Coincidencia: {s.resultado_ia.nivel}
                      </h4>

                      <p>{s.resultado_ia.resumen}</p>

                      <strong>Similitudes</strong>
                      {s.resultado_ia.coincidencias?.map(
                        (item, i) => (
                          <p key={i}>âœ“ {item}</p>
                        )
                      )}

                      <strong>Diferencias</strong>
                      {s.resultado_ia.diferencias?.map(
                        (item, i) => (
                          <p key={i}>â€¢ {item}</p>
                        )
                      )}

                      <strong>AmbigÃ¼edades</strong>
                      {s.resultado_ia.ambiguedades?.map(
                        (item, i) => (
                          <p key={i}>? {item}</p>
                        )
                      )}
                    </div>
                  )}

                  {!admin && s.entrevista_fecha && (
                    <div className="rf-ai-result">
                      Entrevista:{" "}
                      {new Date(
                        s.entrevista_fecha
                      ).toLocaleString()}
                    </div>
                  )}

                  {admin && (
                    <div className="rf-review">
                      {[
                        "pendiente",
                        "sin_coincidencia",
                        "posible_coincidencia"
                      ].includes(s.estado_verificacion) && (
                        <>
                          <button
                            className="rf-secondary"
                            disabled={ocupado}
                            onClick={() => reintentarIA(
                              s.id_solicitud
                            )}
                          >
                            âœ¦ Comparar con IA
                          </button>

                          <label>Fecha y hora de entrevista</label>

                          <input
                            type="datetime-local"
                            value={entrevista}
                            onChange={e =>
                              setEntrevista(e.target.value)
                            }
                          />

                          <button
                            className="rf-primary rf-inline"
                            disabled={ocupado}
                            onClick={() => verificar(
                              s.id_solicitud,
                              "entrevista"
                            )}
                          >
                            Programar entrevista
                          </button>
                        </>
                      )}

                      {[
                        "entrevista",
                        "verificado"
                      ].includes(s.estado_verificacion) && (
                        <>
                          <label>
                            Observaciones de verificaciÃ³n
                          </label>

                          <textarea
                            rows={3}
                            value={observacion}
                            onChange={e =>
                              setObservacion(e.target.value)
                            }
                            placeholder="Registra las respuestas y pruebas revisadas"
                          />

                          {s.estado_verificacion === "entrevista" && (
                            <div className="rf-review-actions">
                              <button
                                className="rf-secondary"
                                disabled={ocupado}
                                onClick={() => verificar(
                                  s.id_solicitud,
                                  "verificado"
                                )}
                              >
                                Verificar propiedad
                              </button>

                              <button
                                className="rf-danger"
                                disabled={ocupado}
                                onClick={() => verificar(
                                  s.id_solicitud,
                                  "rechazado"
                                )}
                              >
                                Rechazar
                              </button>
                            </div>
                          )}

                          {s.estado_verificacion === "verificado" && (
                            <button
                              className="rf-primary rf-inline"
                              disabled={ocupado}
                              onClick={() => verificar(
                                s.id_solicitud,
                                "entregado"
                              )}
                            >
                              Confirmar entrega fÃ­sica
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>

            {!ocupado && solicitudes.length === 0 && (
              <div className="rf-empty">
                <span>â—Ž</span>
                <h3>No hay solicitudes</h3>
                <p>
                  Las descripciones aparecerÃ¡n aquÃ­
                  cuando sean registradas.
                </p>
              </div>
            )}
          </>
        )}

        {/* PERFIL */}

        {pantalla === "perfil" && (
          <section className="rf-panel rf-profile">
            <div className="rf-profile-header">
              <span className="rf-avatar rf-large">
                {usuario.nombre[0]?.toUpperCase()}
              </span>

              <div>
                <h2>{usuario.nombre}</h2>
                <p>{usuario.correo}</p>
                <span className="rf-chip">
                  {usuario.rol}
                </span>
              </div>
            </div>

            <form
              className="rf-form"
              onSubmit={guardarPerfil}
            >
              <label>Nombre completo</label>
              <input
                required
                value={nombrePerfil}
                onChange={e =>
                  setNombrePerfil(e.target.value)
                }
              />

              <label>Correo institucional</label>
              <input
                required
                type="email"
                value={correoPerfil}
                onChange={e =>
                  setCorreoPerfil(e.target.value)
                }
              />

              <button className="rf-primary">
                Guardar cambios
              </button>
            </form>
          </section>
        )}

      </main>
    </div>
  );
}

export default App;

