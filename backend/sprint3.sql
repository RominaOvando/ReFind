
-- REFIND - SPRINT 3

-- 1. TABLA DE SOLICITUDES

CREATE TABLE IF NOT EXISTS solicitudes (

    id_solicitud SERIAL PRIMARY KEY,

    id_objeto INTEGER NOT NULL
        REFERENCES objetos(id_objeto)
        ON DELETE CASCADE,

    id_usuario INTEGER NOT NULL
        REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE,

    descripcion_propiedad TEXT NOT NULL,

    estado VARCHAR(20) NOT NULL
        DEFAULT 'pendiente'
        CHECK (
            estado IN (
                'pendiente',
                'aprobada',
                'rechazada'
            )
        ),

    observacion_admin TEXT,

    revisado_por INTEGER
        REFERENCES usuarios(id_usuario)
        ON DELETE SET NULL,

    fecha_solicitud TIMESTAMPTZ DEFAULT NOW(),

    fecha_revision TIMESTAMPTZ,

    CONSTRAINT solicitud_unica
        UNIQUE (id_objeto, id_usuario)
);

-- 2. ÍNDICES

CREATE INDEX IF NOT EXISTS idx_solicitudes_estado
ON solicitudes(estado);

CREATE INDEX IF NOT EXISTS idx_solicitudes_usuario
ON solicitudes(id_usuario);

CREATE INDEX IF NOT EXISTS idx_solicitudes_objeto
ON solicitudes(id_objeto);
