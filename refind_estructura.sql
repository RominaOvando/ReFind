--
-- PostgreSQL database dump
--

\restrict WkweSDIHXaZ9tYKV1RQUChPEKGqXTjscvBJoBa1ZP2y5R9YVpIIvmtd1TrQNKxN

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: refind_registrar_entrega(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.refind_registrar_entrega() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN

    -- Al programar una entrevista, el objeto permanece activo.
    IF NEW.estado = 'entrevista'
       AND OLD.estado IS DISTINCT FROM 'entrevista'
    THEN
        UPDATE objetos
        SET estado = 'activo'
        WHERE id_objeto = NEW.id_objeto
          AND estado <> 'resuelto';
    END IF;

    -- Si se rechaza la entrega, el objeto permanece activo.
    IF NEW.estado = 'rechazado'
       AND OLD.estado = 'entrevista'
    THEN
        UPDATE objetos
        SET estado = 'activo'
        WHERE id_objeto = NEW.id_objeto
          AND estado <> 'resuelto';
    END IF;

    -- La entrega confirmada será registrada por el backend.
    -- El backend identifica a los participantes, guarda el
    -- historial y actualiza el objeto dentro de una transacción.
    RETURN NEW;

END;
$$;


--
-- Name: refind_validar_cambio_coincidencia(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.refind_validar_cambio_coincidencia() RETURNS trigger
    LANGUAGE plpgsql
    AS $_$
DECLARE
    ya_ocupado BOOLEAN;
BEGIN

    -- Si el estado no cambia, permitir la actualización.
    IF NEW.estado IS NOT DISTINCT FROM OLD.estado THEN
        RETURN NEW;
    END IF;

    -- Validar la programación de entrevistas.
    IF NEW.estado = 'entrevista' THEN

        PERFORM 1
        FROM objetos
        WHERE id_objeto = NEW.id_objeto
        FOR UPDATE;

        IF EXISTS (
            SELECT 1
            FROM objetos
            WHERE id_objeto = NEW.id_objeto
              AND estado = 'resuelto'
        ) THEN
            RAISE EXCEPTION
                'El objeto ya fue entregado';
        END IF;

        EXECUTE format(
            'SELECT EXISTS (
                SELECT 1
                FROM %s
                WHERE id_objeto = $1
                  AND id_coincidencia <> $2
                  AND estado = ''entrevista''
            )',
            TG_RELID::regclass
        )
        INTO ya_ocupado
        USING NEW.id_objeto, NEW.id_coincidencia;

        IF ya_ocupado THEN
            RAISE EXCEPTION
                'Este objeto ya tiene una entrevista activa';
        END IF;

    END IF;

    -- Validar la confirmación de entrega.
    IF NEW.estado = 'entregado' THEN

        -- Debe existir un administrador identificado.
        IF NEW.decidido_por IS NULL
           OR NOT EXISTS (
               SELECT 1
               FROM usuarios
               WHERE id_usuario = NEW.decidido_por
                 AND rol = 'administrador'
           )
        THEN
            RAISE EXCEPTION
                'La entrega requiere un administrador válido';
        END IF;

        -- Las observaciones son obligatorias.
        IF NEW.observacion IS NULL
           OR LENGTH(TRIM(NEW.observacion)) < 10
        THEN
            RAISE EXCEPTION
                'Debe registrar las observaciones de la entrega';
        END IF;

        -- La coincidencia debe estar en entrevista.
        IF OLD.estado <> 'entrevista' THEN
            RAISE EXCEPTION
                'Primero debe realizarse la entrevista';
        END IF;

        -- El objeto debe seguir disponible.
        IF NOT EXISTS (
            SELECT 1
            FROM objetos
            WHERE id_objeto = NEW.id_objeto
              AND estado = 'activo'
        ) THEN
            RAISE EXCEPTION
                'El objeto ya no está disponible';
        END IF;

    END IF;

    RETURN NEW;
END;
$_$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: busquedas_perdidas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.busquedas_perdidas (
    id_busqueda integer NOT NULL,
    id_usuario integer NOT NULL,
    titulo character varying(120) NOT NULL,
    categoria character varying(50) NOT NULL,
    descripcion_propiedad text NOT NULL,
    marca_declarada character varying(100) DEFAULT ''::character varying,
    color_declarado character varying(100) DEFAULT ''::character varying,
    tipo_conexion_declarado character varying(100) DEFAULT ''::character varying,
    lugar_perdida character varying(150) DEFAULT ''::character varying,
    fecha_perdida date NOT NULL,
    imagen_estudiante character varying(255),
    estado character varying(30) DEFAULT 'pendiente'::character varying NOT NULL,
    total_comparados integer DEFAULT 0 NOT NULL,
    total_coincidencias integer DEFAULT 0 NOT NULL,
    error_analisis text,
    fecha_registro timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: busquedas_perdidas_id_busqueda_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.busquedas_perdidas_id_busqueda_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: busquedas_perdidas_id_busqueda_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.busquedas_perdidas_id_busqueda_seq OWNED BY public.busquedas_perdidas.id_busqueda;


--
-- Name: coincidencias_busqueda; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.coincidencias_busqueda (
    id_coincidencia integer NOT NULL,
    id_busqueda integer NOT NULL,
    id_objeto integer NOT NULL,
    resultado_ia jsonb DEFAULT '{}'::jsonb NOT NULL,
    porcentaje integer,
    estado character varying(30) DEFAULT 'pendiente'::character varying NOT NULL,
    entrevista_fecha timestamp with time zone,
    observacion text,
    decidido_por integer,
    fecha_entrega timestamp with time zone,
    fecha_comparacion timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT coincidencias_busqueda_porcentaje_check CHECK (((porcentaje IS NULL) OR ((porcentaje >= 0) AND (porcentaje <= 100))))
);


--
-- Name: coincidencias_busqueda_id_coincidencia_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.coincidencias_busqueda_id_coincidencia_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: coincidencias_busqueda_id_coincidencia_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.coincidencias_busqueda_id_coincidencia_seq OWNED BY public.coincidencias_busqueda.id_coincidencia;


--
-- Name: historial_entregas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.historial_entregas (
    id_entrega bigint NOT NULL,
    id_coincidencia integer NOT NULL,
    id_busqueda integer NOT NULL,
    id_objeto integer NOT NULL,
    nombre_objeto character varying(120) NOT NULL,
    id_administrador integer NOT NULL,
    nombre_administrador character varying(100) NOT NULL,
    correo_administrador character varying(150) NOT NULL,
    id_estudiante integer NOT NULL,
    nombre_estudiante character varying(100) NOT NULL,
    correo_estudiante character varying(150) NOT NULL,
    observaciones text NOT NULL,
    fecha_entrega timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: historial_entregas_id_entrega_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.historial_entregas_id_entrega_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: historial_entregas_id_entrega_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.historial_entregas_id_entrega_seq OWNED BY public.historial_entregas.id_entrega;


--
-- Name: objetos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.objetos (
    id_objeto integer NOT NULL,
    id_usuario integer NOT NULL,
    tipo character varying(12) NOT NULL,
    titulo character varying(120) NOT NULL,
    descripcion text NOT NULL,
    categoria character varying(50) NOT NULL,
    lugar character varying(150) NOT NULL,
    fecha_evento date NOT NULL,
    estado character varying(12) DEFAULT 'activo'::character varying NOT NULL,
    fecha_publicacion timestamp with time zone DEFAULT now(),
    fecha_actualizacion timestamp with time zone DEFAULT now(),
    marca character varying(100),
    color character varying(100),
    tipo_conexion character varying(100),
    caracteristicas_privadas text,
    imagen_privada character varying(255),
    CONSTRAINT check_estado CHECK (((estado)::text = ANY ((ARRAY['activo'::character varying, 'resuelto'::character varying])::text[]))),
    CONSTRAINT check_tipo CHECK (((tipo)::text = ANY ((ARRAY['perdido'::character varying, 'encontrado'::character varying])::text[])))
);


--
-- Name: objetos_id_objeto_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.objetos_id_objeto_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: objetos_id_objeto_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.objetos_id_objeto_seq OWNED BY public.objetos.id_objeto;


--
-- Name: refind_historial_entregas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refind_historial_entregas (
    id_entrega bigint NOT NULL,
    id_coincidencia integer NOT NULL,
    id_busqueda integer,
    id_objeto integer NOT NULL,
    objeto text NOT NULL,
    id_admin integer NOT NULL,
    nombre_entrego text NOT NULL,
    correo_entrego text NOT NULL,
    id_estudiante integer NOT NULL,
    nombre_recibio text NOT NULL,
    correo_recibio text NOT NULL,
    observaciones text NOT NULL,
    fecha_entrega timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: refind_historial_entregas_id_entrega_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.refind_historial_entregas_id_entrega_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: refind_historial_entregas_id_entrega_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.refind_historial_entregas_id_entrega_seq OWNED BY public.refind_historial_entregas.id_entrega;


--
-- Name: refind_preparacion_entregas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refind_preparacion_entregas (
    id_coincidencia integer NOT NULL,
    id_admin integer NOT NULL,
    observaciones text NOT NULL,
    preparado_en timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: solicitudes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solicitudes (
    id_solicitud integer NOT NULL,
    id_objeto integer NOT NULL,
    id_usuario integer NOT NULL,
    descripcion_propiedad text NOT NULL,
    estado character varying(20) DEFAULT 'pendiente'::character varying NOT NULL,
    observacion_admin text,
    revisado_por integer,
    fecha_solicitud timestamp with time zone DEFAULT now(),
    fecha_revision timestamp with time zone,
    marca_declarada character varying(100),
    color_declarado character varying(100),
    tipo_conexion_declarado character varying(100),
    lugar_perdida character varying(150),
    fecha_perdida date,
    imagen_estudiante character varying(255),
    resultado_ia jsonb,
    estado_verificacion character varying(30) DEFAULT 'pendiente'::character varying,
    entrevista_fecha timestamp with time zone,
    observacion_entrevista text,
    fecha_entrega timestamp with time zone,
    decidido_por integer,
    CONSTRAINT solicitudes_estado_check CHECK (((estado)::text = ANY ((ARRAY['pendiente'::character varying, 'aprobada'::character varying, 'rechazada'::character varying])::text[]))),
    CONSTRAINT solicitudes_estado_verificacion_check CHECK (((estado_verificacion)::text = ANY ((ARRAY['pendiente'::character varying, 'posible_coincidencia'::character varying, 'sin_coincidencia'::character varying, 'entrevista'::character varying, 'verificado'::character varying, 'rechazado'::character varying, 'entregado'::character varying])::text[])))
);


--
-- Name: solicitudes_id_solicitud_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solicitudes_id_solicitud_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solicitudes_id_solicitud_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solicitudes_id_solicitud_seq OWNED BY public.solicitudes.id_solicitud;


--
-- Name: usuarios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuarios (
    id_usuario integer NOT NULL,
    nombre character varying(100) NOT NULL,
    correo character varying(150) NOT NULL,
    password_hash character varying(255) NOT NULL,
    rol character varying(30) DEFAULT 'estudiante'::character varying NOT NULL,
    fecha_registro timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: usuarios_id_usuario_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.usuarios_id_usuario_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: usuarios_id_usuario_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.usuarios_id_usuario_seq OWNED BY public.usuarios.id_usuario;


--
-- Name: busquedas_perdidas id_busqueda; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.busquedas_perdidas ALTER COLUMN id_busqueda SET DEFAULT nextval('public.busquedas_perdidas_id_busqueda_seq'::regclass);


--
-- Name: coincidencias_busqueda id_coincidencia; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coincidencias_busqueda ALTER COLUMN id_coincidencia SET DEFAULT nextval('public.coincidencias_busqueda_id_coincidencia_seq'::regclass);


--
-- Name: historial_entregas id_entrega; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_entregas ALTER COLUMN id_entrega SET DEFAULT nextval('public.historial_entregas_id_entrega_seq'::regclass);


--
-- Name: objetos id_objeto; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objetos ALTER COLUMN id_objeto SET DEFAULT nextval('public.objetos_id_objeto_seq'::regclass);


--
-- Name: refind_historial_entregas id_entrega; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refind_historial_entregas ALTER COLUMN id_entrega SET DEFAULT nextval('public.refind_historial_entregas_id_entrega_seq'::regclass);


--
-- Name: solicitudes id_solicitud; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes ALTER COLUMN id_solicitud SET DEFAULT nextval('public.solicitudes_id_solicitud_seq'::regclass);


--
-- Name: usuarios id_usuario; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios ALTER COLUMN id_usuario SET DEFAULT nextval('public.usuarios_id_usuario_seq'::regclass);


--
-- Name: busquedas_perdidas busquedas_perdidas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.busquedas_perdidas
    ADD CONSTRAINT busquedas_perdidas_pkey PRIMARY KEY (id_busqueda);


--
-- Name: coincidencias_busqueda coincidencias_busqueda_id_busqueda_id_objeto_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coincidencias_busqueda
    ADD CONSTRAINT coincidencias_busqueda_id_busqueda_id_objeto_key UNIQUE (id_busqueda, id_objeto);


--
-- Name: coincidencias_busqueda coincidencias_busqueda_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coincidencias_busqueda
    ADD CONSTRAINT coincidencias_busqueda_pkey PRIMARY KEY (id_coincidencia);


--
-- Name: historial_entregas historial_entregas_id_coincidencia_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_entregas
    ADD CONSTRAINT historial_entregas_id_coincidencia_key UNIQUE (id_coincidencia);


--
-- Name: historial_entregas historial_entregas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_entregas
    ADD CONSTRAINT historial_entregas_pkey PRIMARY KEY (id_entrega);


--
-- Name: objetos objetos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objetos
    ADD CONSTRAINT objetos_pkey PRIMARY KEY (id_objeto);


--
-- Name: refind_historial_entregas refind_historial_entregas_id_coincidencia_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refind_historial_entregas
    ADD CONSTRAINT refind_historial_entregas_id_coincidencia_key UNIQUE (id_coincidencia);


--
-- Name: refind_historial_entregas refind_historial_entregas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refind_historial_entregas
    ADD CONSTRAINT refind_historial_entregas_pkey PRIMARY KEY (id_entrega);


--
-- Name: refind_preparacion_entregas refind_preparacion_entregas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refind_preparacion_entregas
    ADD CONSTRAINT refind_preparacion_entregas_pkey PRIMARY KEY (id_coincidencia);


--
-- Name: solicitudes solicitud_unica; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitud_unica UNIQUE (id_objeto, id_usuario);


--
-- Name: solicitudes solicitudes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_pkey PRIMARY KEY (id_solicitud);


--
-- Name: usuarios usuarios_correo_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_correo_key UNIQUE (correo);


--
-- Name: usuarios usuarios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_pkey PRIMARY KEY (id_usuario);


--
-- Name: idx_busquedas_estado; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_busquedas_estado ON public.busquedas_perdidas USING btree (estado);


--
-- Name: idx_busquedas_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_busquedas_usuario ON public.busquedas_perdidas USING btree (id_usuario);


--
-- Name: idx_coincidencias_busqueda; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_coincidencias_busqueda ON public.coincidencias_busqueda USING btree (id_busqueda);


--
-- Name: idx_coincidencias_objeto; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_coincidencias_objeto ON public.coincidencias_busqueda USING btree (id_objeto);


--
-- Name: idx_historial_estudiante; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_historial_estudiante ON public.historial_entregas USING btree (id_estudiante);


--
-- Name: idx_historial_fecha; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_historial_fecha ON public.historial_entregas USING btree (fecha_entrega DESC);


--
-- Name: idx_objetos_categoria; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_objetos_categoria ON public.objetos USING btree (categoria);


--
-- Name: idx_objetos_fecha; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_objetos_fecha ON public.objetos USING btree (fecha_publicacion DESC);


--
-- Name: idx_objetos_tipo; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_objetos_tipo ON public.objetos USING btree (tipo);


--
-- Name: idx_objetos_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_objetos_usuario ON public.objetos USING btree (id_usuario);


--
-- Name: idx_refind_historial_estudiante; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_refind_historial_estudiante ON public.refind_historial_entregas USING btree (id_estudiante);


--
-- Name: idx_refind_historial_fecha; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_refind_historial_fecha ON public.refind_historial_entregas USING btree (fecha_entrega DESC);


--
-- Name: idx_solicitudes_estado; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_solicitudes_estado ON public.solicitudes USING btree (estado);


--
-- Name: idx_solicitudes_fecha; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_solicitudes_fecha ON public.solicitudes USING btree (fecha_solicitud DESC);


--
-- Name: idx_solicitudes_objeto; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_solicitudes_objeto ON public.solicitudes USING btree (id_objeto);


--
-- Name: idx_solicitudes_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_solicitudes_usuario ON public.solicitudes USING btree (id_usuario);


--
-- Name: idx_solicitudes_verificacion; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_solicitudes_verificacion ON public.solicitudes USING btree (estado_verificacion);


--
-- Name: idx_una_entrevista_por_objeto; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_una_entrevista_por_objeto ON public.coincidencias_busqueda USING btree (id_objeto) WHERE ((estado)::text = 'entrevista'::text);


--
-- Name: ux_refind_entrevista_por_objeto; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_refind_entrevista_por_objeto ON public.coincidencias_busqueda USING btree (id_objeto) WHERE ((estado)::text = 'entrevista'::text);


--
-- Name: coincidencias_busqueda trg_refind_registrar_entrega; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_refind_registrar_entrega AFTER UPDATE OF estado ON public.coincidencias_busqueda FOR EACH ROW EXECUTE FUNCTION public.refind_registrar_entrega();


--
-- Name: coincidencias_busqueda trg_refind_validar_coincidencia; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_refind_validar_coincidencia BEFORE UPDATE OF estado ON public.coincidencias_busqueda FOR EACH ROW EXECUTE FUNCTION public.refind_validar_cambio_coincidencia();


--
-- Name: busquedas_perdidas busquedas_perdidas_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.busquedas_perdidas
    ADD CONSTRAINT busquedas_perdidas_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id_usuario);


--
-- Name: coincidencias_busqueda coincidencias_busqueda_decidido_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coincidencias_busqueda
    ADD CONSTRAINT coincidencias_busqueda_decidido_por_fkey FOREIGN KEY (decidido_por) REFERENCES public.usuarios(id_usuario);


--
-- Name: coincidencias_busqueda coincidencias_busqueda_id_busqueda_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coincidencias_busqueda
    ADD CONSTRAINT coincidencias_busqueda_id_busqueda_fkey FOREIGN KEY (id_busqueda) REFERENCES public.busquedas_perdidas(id_busqueda) ON DELETE CASCADE;


--
-- Name: coincidencias_busqueda coincidencias_busqueda_id_objeto_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coincidencias_busqueda
    ADD CONSTRAINT coincidencias_busqueda_id_objeto_fkey FOREIGN KEY (id_objeto) REFERENCES public.objetos(id_objeto);


--
-- Name: objetos fk_objetos_usuario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objetos
    ADD CONSTRAINT fk_objetos_usuario FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id_usuario) ON DELETE CASCADE;


--
-- Name: solicitudes solicitudes_decidido_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_decidido_por_fkey FOREIGN KEY (decidido_por) REFERENCES public.usuarios(id_usuario) ON DELETE SET NULL;


--
-- Name: solicitudes solicitudes_id_objeto_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_id_objeto_fkey FOREIGN KEY (id_objeto) REFERENCES public.objetos(id_objeto) ON DELETE CASCADE;


--
-- Name: solicitudes solicitudes_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id_usuario) ON DELETE CASCADE;


--
-- Name: solicitudes solicitudes_revisado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes
    ADD CONSTRAINT solicitudes_revisado_por_fkey FOREIGN KEY (revisado_por) REFERENCES public.usuarios(id_usuario) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict WkweSDIHXaZ9tYKV1RQUChPEKGqXTjscvBJoBa1ZP2y5R9YVpIIvmtd1TrQNKxN

