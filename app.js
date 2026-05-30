const session = require('express-session');
const express = require('express');
const path = require('path');
const pool = require('./db/conexion');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    secret: 'plan_mundial_2026',
    resave: false,
    saveUninitialized: false,
  })
);

app.use((req, res, next) => {
  res.locals.usuario = req.session.usuario || null;
  next();
});

function verificarSesion(req, res, next) {
  if (!req.session.usuario) {
    return res.redirect('/login');
  }
  next();
}

function verificarAdmin(req, res, next) {
  if (!req.session.usuario) {
    return res.redirect('/login');
  }

  if (req.session.usuario.tipo_usuario !== 'admin') {
    return res.redirect('/');
  }

  next();
}

function verificarEditorOAdmin(req, res, next) {
  if (!req.session.usuario) {
    return res.redirect('/login');
  }

  if (
    req.session.usuario.tipo_usuario !== 'admin' &&
    req.session.usuario.tipo_usuario !== 'editor'
  ) {
    return res.redirect('/');
  }

  next();
}

app.use(express.static(path.join(__dirname, 'public')));

/* LOGIN */
app.get('/login', (req, res) => {
  res.render('login', {
    title: 'Iniciar sesión',
    error: null
  });
});

app.post('/login', async (req, res) => {
  try {
    const { correo, contrasena } = req.body;

    const resultado = await pool.query(
      `SELECT *
       FROM usuario
       WHERE correo = $1
       AND contrasena = $2`,
      [correo, contrasena]
    );

    if (resultado.rows.length === 0) {
      return res.render('login', {
        title: 'Iniciar sesión',
        error: 'Correo o contraseña incorrectos'
      });
    }

    req.session.usuario = resultado.rows[0];
    res.redirect('/');

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

/* PÁGINAS PÚBLICAS */
app.get('/', async (req, res) => {
  try {
    const partidos = await pool.query('SELECT * FROM vw_partidos ORDER BY fecha, hora LIMIT 3');
    const totalPartidos = await pool.query('SELECT fn_total_partidos() AS total');

    res.render('index', {
      title: 'Inicio',
      partidos: partidos.rows,
      totalPartidos: totalPartidos.rows[0].total
    });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

app.get('/partidos', async (req, res) => {
  try {
    const resultado = await pool.query('SELECT * FROM vw_partidos ORDER BY fecha, hora');
    res.render('partidos', { title: 'Partidos', partidos: resultado.rows });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

app.get('/estadios', async (req, res) => {
  try {
    const resultado = await pool.query('SELECT * FROM vw_estadios ORDER BY nombre_estadio');
    res.render('estadios', { title: 'Estadios', estadios: resultado.rows });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

app.get('/restaurantes', async (req, res) => {
  try {
    const resultado = await pool.query('SELECT * FROM vw_restaurantes ORDER BY nombre_restaurante');
    res.render('restaurantes', { title: 'Restaurantes', restaurantes: resultado.rows });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

app.get('/lugares', async (req, res) => {
  try {
    const resultado = await pool.query('SELECT * FROM vw_lugares_turisticos ORDER BY nombre_lugar');
    res.render('lugares', { title: 'Lugares turísticos', lugares: resultado.rows });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

app.get('/transporte', async (req, res) => {
  try {
    const resultado = await pool.query(`
      SELECT 
        t.id_transporte,
        t.tipo_transporte,
        t.nombre_servicio,
        t.costo_aprox,
        t.hora_apertura,
        t.hora_cierre,
        c.nombre_ciudad
      FROM transporte t
      INNER JOIN ciudad c ON t.id_ciudad = c.id_ciudad
      ORDER BY c.nombre_ciudad, t.nombre_servicio
    `);

    res.render('transporte', {
      title: 'Transporte',
      transportes: resultado.rows
    });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* ESTADÍSTICAS */
app.get('/funciones', async (req, res) => {
  try {
    const ciudades = await pool.query('SELECT * FROM ciudad ORDER BY id_ciudad');

    const estadisticas = {
      totalPartidos: null,
      totalRestaurantes: null,
      totalLugares: null,
      partidosCiudad: []
    };

    res.render('funciones', {
      title: 'Estadísticas',
      ciudades: ciudades.rows,
      estadisticas
    });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

app.post('/funciones', async (req, res) => {
  try {
    const { id_ciudad } = req.body;

    const ciudades = await pool.query('SELECT * FROM ciudad ORDER BY id_ciudad');
    const totalPartidos = await pool.query('SELECT fn_total_partidos() AS total');
    const totalRestaurantes = await pool.query('SELECT fn_total_restaurantes_ciudad($1) AS total', [id_ciudad]);
    const totalLugares = await pool.query('SELECT fn_total_lugares_ciudad($1) AS total', [id_ciudad]);
    const partidosCiudad = await pool.query('SELECT * FROM fn_partidos_por_ciudad($1)', [id_ciudad]);

    const estadisticas = {
      totalPartidos: totalPartidos.rows[0].total,
      totalRestaurantes: totalRestaurantes.rows[0].total,
      totalLugares: totalLugares.rows[0].total,
      partidosCiudad: partidosCiudad.rows
    };

    res.render('funciones', {
      title: 'Estadísticas',
      ciudades: ciudades.rows,
      estadisticas
    });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* MI ITINERARIO */
app.get('/itinerario', verificarSesion, async (req, res) => {
  try {
    const partidos = await pool.query('SELECT * FROM vw_partidos ORDER BY fecha, hora');
    const restaurantes = await pool.query('SELECT * FROM restaurante ORDER BY nombre_restaurante');

    const itinerario = await pool.query(
      `SELECT *
       FROM itinerario
       WHERE id_usuario = $1
       ORDER BY fecha, hora`,
      [req.session.usuario.id_usuario]
    );

    res.render('itinerario', {
      title: 'Mi itinerario',
      partidos: partidos.rows,
      restaurantes: restaurantes.rows,
      itinerario: itinerario.rows
    });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

app.post('/itinerario/partido', verificarSesion, async (req, res) => {
  try {
    const { id_partido, fecha, hora, descripcion } = req.body;

    await pool.query(
      'CALL sp_agregar_itinerario_partido($1, $2, $3, $4, $5)',
      [
        req.session.usuario.id_usuario,
        id_partido,
        fecha,
        hora,
        descripcion
      ]
    );

    res.redirect('/itinerario');

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

app.post('/itinerario/restaurante', verificarSesion, async (req, res) => {
  try {
    const { id_restaurante, fecha, hora, descripcion } = req.body;

    await pool.query(
      'CALL sp_agregar_itinerario_restaurante($1, $2, $3, $4, $5)',
      [
        req.session.usuario.id_usuario,
        id_restaurante,
        fecha,
        hora,
        descripcion
      ]
    );

    res.redirect('/itinerario');

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* TRANSACCIONES / ADMINISTRACIÓN */
app.get('/transacciones', verificarEditorOAdmin, async (req, res) => {
  try {
    const ciudades = await pool.query('SELECT * FROM ciudad ORDER BY nombre_ciudad');
    const equipos = await pool.query('SELECT * FROM equipo ORDER BY nombre_equipo');
    const estadios = await pool.query('SELECT * FROM estadio ORDER BY nombre_estadio');

    const restaurantes = await pool.query(`
      SELECT r.*, c.nombre_ciudad
      FROM restaurante r
      INNER JOIN ciudad c ON r.id_ciudad = c.id_ciudad
      ORDER BY r.id_restaurante
    `);

    const transportes = await pool.query(`
      SELECT t.*, c.nombre_ciudad
      FROM transporte t
      INNER JOIN ciudad c ON t.id_ciudad = c.id_ciudad
      ORDER BY t.id_transporte
    `);

    const partidos = await pool.query(`
      SELECT * FROM vw_partidos
      ORDER BY fecha, hora
    `);

    res.render('transacciones', {
      title: 'Transacciones',
      ciudades: ciudades.rows,
      equipos: equipos.rows,
      estadios: estadios.rows,
      restaurantes: restaurantes.rows,
      transportes: transportes.rows,
      partidos: partidos.rows
    });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* Alias por si alguna parte manda a /admin */
app.get('/admin', verificarEditorOAdmin, async (req, res) => {
  res.redirect('/transacciones');
});

/* AGREGAR RESTAURANTE */
app.post('/transacciones/restaurante', verificarEditorOAdmin, async (req, res) => {
  try {
    const {
      nombre,
      tipo_comida,
      rango_precio,
      direccion,
      hora_apertura,
      hora_cierre,
      sitio_web,
      ruta_imagen,
      id_ciudad
    } = req.body;

    await pool.query(
      'CALL sp_agregar_restaurante($1, $2, $3, $4, $5, $6, $7, $8, $9)',
      [
        nombre,
        tipo_comida,
        rango_precio,
        direccion,
        hora_apertura,
        hora_cierre,
        sitio_web,
        ruta_imagen,
        id_ciudad
      ]
    );

    res.redirect('/transacciones');

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* ACTUALIZAR COSTO TRANSPORTE */
app.post('/transacciones/transporte', verificarEditorOAdmin, async (req, res) => {
  try {
    const { id_transporte, nuevo_costo } = req.body;

    await pool.query(
      'CALL sp_actualizar_costo_transporte($1, $2)',
      [id_transporte, nuevo_costo]
    );

    res.redirect('/transacciones');

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* AGREGAR PARTIDO */
app.post('/transacciones/partido', verificarEditorOAdmin, async (req, res) => {
  try {
    const {
      fecha,
      hora,
      fase,
      id_estadio,
      id_equipo_local,
      id_equipo_visitante
    } = req.body;

    await pool.query(
      'CALL sp_agregar_partido($1, $2, $3, $4, $5, $6)',
      [fecha, hora, fase, id_estadio, id_equipo_local, id_equipo_visitante]
    );

    res.redirect('/transacciones');

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* ELIMINAR RESTAURANTE */
app.post('/transacciones/restaurante/eliminar/:id', verificarEditorOAdmin, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM restaurante WHERE id_restaurante = $1',
      [req.params.id]
    );

    res.redirect('/transacciones');

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* ELIMINAR PARTIDO */
app.post('/transacciones/partido/eliminar/:id', verificarEditorOAdmin, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM partido WHERE id_partido = $1',
      [req.params.id]
    );

    res.redirect('/transacciones');

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* ELIMINAR TRANSPORTE */
app.post('/transacciones/transporte/eliminar/:id', verificarEditorOAdmin, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM transporte WHERE id_transporte = $1',
      [req.params.id]
    );

    res.redirect('/transacciones');

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});
/* AUDITORÍA */
app.get('/bitacora', verificarAdmin, async (req, res) => {
  try {
    const resultado = await pool.query(
      'SELECT * FROM bitacora ORDER BY fecha_hora DESC LIMIT 50'
    );

    res.render('bitacora', {
      title: 'Historial de actividades',
      registros: resultado.rows
    });

  } catch (error) {
    res.render('error', { title: 'Error', error });
  }
});

/* 404 */
app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Página no encontrada',
    error: { message: 'La ruta solicitada no existe.' }
  });
});

app.listen(PORT, () => {
  console.log(`Servidor iniciado en http://localhost:${PORT}`);
});