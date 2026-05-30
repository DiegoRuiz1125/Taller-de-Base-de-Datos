# Plan Mundial MX

Proyecto web con Node.js, Express, EJS y PostgreSQL.

## Instalación

```bash
npm install
```

Copia el archivo `.env.example` y renómbralo a `.env`.

Edita la contraseña de PostgreSQL:

```env
DB_PASSWORD=tu_contraseña
```

## Ejecutar

```bash
npm start
```

Abrir en el navegador:

```text
http://localhost:3000
```

## Requisitos cubiertos

- Conexión a PostgreSQL.
- Consulta de catálogos: partidos, estadios, restaurantes, lugares turísticos y transporte.
- Llamadas a funciones almacenadas.
- Llamadas a procedimientos almacenados.
- Menú de transacciones.
- Consulta de bitácora.
