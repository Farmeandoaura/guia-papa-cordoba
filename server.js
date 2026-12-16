require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { MercadoPagoConfig, Preference, Payment } = require('mercadopago');

const app = express();

// ============================================================
// PASO 1 - CONFIGURACION SEGURA
// ============================================================

// Si falta el token, el servidor NO arranca. Asi no falla en silencio.
const accessToken = (process.env.MP_ACCESS_TOKEN || '').trim();
if (!accessToken) {
  console.error('ERROR: Falta MP_ACCESS_TOKEN en el archivo .env. El servidor no arranco.');
  process.exit(1);
}

// URL publica de tu pagina. Cambiala solo si cambias de dominio.
const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://farmeandoaura.github.io/').replace(/\/$/, '') + '/';
// URL publica de este servidor (Render / Railway / etc). Se usa para el webhook.
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');

const client = new MercadoPagoConfig({ accessToken });
const preferenceClient = new Preference(client);
const paymentClient = new Payment(client);

// CORS CERRADO: solo tu pagina y tu computadora pueden llamar al servidor.
const ORIGENES_PERMITIDOS = [
  'https://farmeandoaura.github.io',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5500',
  'http://127.0.0.1:5500'
];
app.use(cors({
  origin: function (origen, callback) {
    // Permite llamadas sin origen (por ejemplo, el webhook de Mercado Pago).
    if (!origen) return callback(null, true);
    if (ORIGENES_PERMITIDOS.indexOf(origen) !== -1) return callback(null, true);
    return callback(new Error('Origen no permitido por CORS'));
  }
}));
app.use(express.json({ limit: '20kb' }));

// ============================================================
// PRECIOS REALES - SOLO EN EL SERVIDOR
// La pagina NUNCA mas manda el precio. Solo manda el id y la cantidad.
// Si alguien cambia el precio en el navegador, el servidor lo ignora.
// ============================================================
const PRODUCTOS = {
  'salchi':       { nombre: 'Plancha Salchi - Perritos Salchicha', precio: 1500 },
  'delacanal':    { nombre: 'Plancha De La Canal - Memes', precio: 1500 },
  'argentina':    { nombre: 'Plancha #09 - Argentina Campeona', precio: 1500 },
  'triple-luna':  { nombre: 'Sticker Triple Luna - Esoterico', precio: 800 },
  'anime':        { nombre: 'Plancha Anime Aura', precio: 1500 },
  'mujer':        { nombre: 'Plancha Mujer Enfocada', precio: 1500 },
  'club-aura':    { nombre: 'Club Aura Dorado - Acceso Premium', precio: 9990 }
};

// ============================================================
// CODIGOS GUARDADOS EN ARCHIVO
// Antes estaban en memoria y se borraban al reiniciar.
// Ahora quedan en codigos.json, al lado de server.js.
// ============================================================
const ARCHIVO_CODIGOS = path.join(__dirname, 'codigos.json');
let codigos = {};
try {
  if (fs.existsSync(ARCHIVO_CODIGOS)) {
    codigos = JSON.parse(fs.readFileSync(ARCHIVO_CODIGOS, 'utf8') || '{}');
  }
} catch (e) {
  console.error('No se pudo leer codigos.json, se empieza vacio.');
  codigos = {};
}
function guardarCodigos() {
  fs.writeFileSync(ARCHIVO_CODIGOS, JSON.stringify(codigos, null, 2), 'utf8');
}
function generarCodigo() {
  // Genera un codigo unico. Repite hasta que no exista.
  let codigo = '';
  do {
    codigo = 'AURA-' + crypto.randomInt(1000, 10000);
  } while (codigos[codigo]);
  return codigo;
}

// ============================================================
// LIMITE ANTI ABUSO SIMPLE
// Maximo 30 llamadas por minuto por IP a crear-preferencia.
// ============================================================
const intentosPorIP = {};
function limiteCrearPreferencia(req, res, next) {
  const ip = req.ip || 'desconocida';
  const ahora = Date.now();
  if (!intentosPorIP[ip]) intentosPorIP[ip] = [];
  intentosPorIP[ip] = intentosPorIP[ip].filter(function (t) { return ahora - t < 60000; });
  if (intentosPorIP[ip].length >= 30) {
    return res.status(429).json({ error: 'Demasiados intentos. Espera 1 minuto.' });
  }
  intentosPorIP[ip].push(ahora);
  next();
}

// ============================================================
// RUTA 1: CREAR PREFERENCIA DE MERCADO PAGO
// ============================================================
app.post('/crear-preferencia', limiteCrearPreferencia, async (req, res) => {
  try {
    const itemsRecibidos = req.body.items || [];
    if (!Array.isArray(itemsRecibidos) || itemsRecibidos.length === 0) {
      return res.status(400).json({ error: 'Carrito vacio' });
    }
    if (itemsRecibidos.length > 20) {
      return res.status(400).json({ error: 'Demasiados productos en el carrito' });
    }

    // Validar cada item contra la lista oficial. Nada de precios del cliente.
    const itemsLimpios = [];
    let esPremium = false;
    for (const item of itemsRecibidos) {
      const id = String(item.id || '').trim();
      const producto = PRODUCTOS[id];
      if (!producto) {
        return res.status(400).json({ error: 'Producto no valido: ' + id });
      }
      const qty = parseInt(item.qty, 10);
      if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
        return res.status(400).json({ error: 'Cantidad no valida para ' + producto.nombre });
      }
      if (id === 'club-aura') esPremium = true;
      itemsLimpios.push({
        id: id,
        title: producto.nombre.slice(0, 100),
        quantity: qty,
        unit_price: producto.precio,
        currency_id: 'ARS'
      });
    }

    const codigo = generarCodigo();
    // El codigo nace como NO PAGADO. Solo el webhook lo marca como pagado.
    codigos[codigo] = {
      pagado: false,
      usado: false,
      esPremium: esPremium,
      creado: new Date().toISOString(),
      pagoId: null
    };
    guardarCodigos();

    const cuerpo = {
      items: itemsLimpios,
      back_urls: {
        success: FRONTEND_URL + '?pago=aprobado&codigo=' + codigo,
        failure: FRONTEND_URL + '?pago=fallo',
        pending: FRONTEND_URL + '?pago=pendiente&codigo=' + codigo
      },
      auto_return: 'approved',
      external_reference: codigo,
      metadata: {
        tienda: 'FarmeandoAuraCBA',
        codigo: codigo,
        esPremium: esPremium,
        entrega: String(req.body.entrega || '').slice(0, 100),
        cliente: String(req.body.cliente || '').slice(0, 100)
      }
    };
    // Si el servidor tiene URL publica, Mercado Pago avisa aca cuando se paga.
    if (PUBLIC_URL) {
      cuerpo.notification_url = PUBLIC_URL + '/webhook-mercadopago';
    }

    const result = await preferenceClient.create({ body: cuerpo });
    res.json({ id: result.id, init_point: result.init_point, codigo: codigo });
  } catch (e) {
    console.error('Error crear-preferencia:', e.message);
    // NUNCA se devuelve el detalle interno al navegador.
    res.status(500).json({ error: 'Error al crear preferencia' });
  }
});

// ============================================================
// RUTA 2: WEBHOOK - MERCADO PAGO AVISA CUANDO SE PAGA
// Esta es la UNICA forma confiable de saber que el pago es real.
// La URL de exito (?pago=aprobado) NO se usa para desbloquear.
// ============================================================
app.post('/webhook-mercadopago', async (req, res) => {
  try {
    const pagoId = req.body && (req.body.data && req.body.data.id);
    const tipo = req.body && req.body.type;
    // Responder rapido para que Mercado Pago no reintente sin parar.
    res.status(200).json({ recibido: true });
    if (tipo !== 'payment' || !pagoId) return;

    const pago = await paymentClient.get({ id: String(pagoId) });
    const estado = pago.status;
    const codigo = pago.external_reference || (pago.metadata && pago.metadata.codigo);

    if (!codigo || !codigos[codigo]) return;

    if (estado === 'approved') {
      codigos[codigo].pagado = true;
      codigos[codigo].pagoId = String(pagoId);
      codigos[codigo].pagadoEl = new Date().toISOString();
      guardarCodigos();
      console.log('Pago aprobado para codigo ' + codigo);
    }
  } catch (e) {
    console.error('Error webhook:', e.message);
  }
});

// ============================================================
// RUTA 3: VERIFICAR CODIGO
// Solo devuelve valido:true si:
//  1) el codigo existe,
//  2) el pago fue aprobado por Mercado Pago (webhook),
//  3) todavia no fue usado.
// El pago por Alias NO se auto-valida: lo confirmas vos por WhatsApp.
// ============================================================
app.post('/verificar-codigo', (req, res) => {
  const c = String(req.body.codigo || '').trim().toUpperCase();
  if (!/^AURA-\d{4}$/.test(c)) {
    return res.json({ valido: false, motivo: 'formato' });
  }
  const registro = codigos[c];
  if (!registro) {
    return res.json({ valido: false, motivo: 'no-existe' });
  }
  if (!registro.pagado) {
    return res.json({ valido: false, motivo: 'sin-pago' });
  }
  if (registro.usado) {
    return res.json({ valido: false, motivo: 'ya-usado' });
  }
  // Marcar como usado: un codigo = un desbloqueo.
  registro.usado = true;
  registro.usadoEl = new Date().toISOString();
  guardarCodigos();
  return res.json({ valido: true, esPremium: !!registro.esPremium });
});

// ============================================================
// RUTA 4: CONSULTA MANUAL - PARA EL PAGO POR ALIAS
// Cuando una clienta te paga por Alias y te avisa por WhatsApp,
// VOS la marcas como pagada desde esta ruta, con tu clave.
// NO la uses en la pagina. Solo vos, con la clave.
// Ejemplo con curl (te lo explico cuando lleguemos a ese paso):
// curl -X POST TU_SERVIDOR/marcar-pagado -H "Content-Type: application/json"
//   -d '{"codigo":"AURA-1234","clave":"TU_CLAVE_SECRETA"}'
// ============================================================
app.post('/marcar-pagado', (req, res) => {
  const clave = String(req.body.clave || '');
  if (!process.env.CLAVE_ADMIN || clave !== process.env.CLAVE_ADMIN) {
    return res.status(403).json({ error: 'No autorizado' });
  }
  const c = String(req.body.codigo || '').trim().toUpperCase();
  if (!codigos[c]) return res.status(404).json({ error: 'Codigo no existe' });
  codigos[c].pagado = true;
  codigos[c].pagoId = 'alias-manual';
  codigos[c].pagadoEl = new Date().toISOString();
  guardarCodigos();
  return res.json({ ok: true, codigo: c });
});


// ============================================================
// PASO 6 - RESPALDO DE CODIGOS
// En Render gratis, el disco se borra en cada despliegue nuevo.
// Por eso: ANTES de subir un cambio, baja el respaldo desde
// /respaldo-codigos?clave=TU_CLAVE y guardalo.
// DESPUES del despliegue, subilo de nuevo con /restaurar-codigos.
// Asi ningun codigo vendido se pierde.
// ============================================================
app.get('/respaldo-codigos', (req, res) => {
  const clave = String(req.query.clave || '');
  if (!process.env.CLAVE_ADMIN || clave !== process.env.CLAVE_ADMIN) {
    return res.status(403).json({ error: 'No autorizado' });
  }
  return res.json(codigos);
});
app.post('/restaurar-codigos', (req, res) => {
  const clave = String(req.body.clave || '');
  if (!process.env.CLAVE_ADMIN || clave !== process.env.CLAVE_ADMIN) {
    return res.status(403).json({ error: 'No autorizado' });
  }
  const datos = req.body.codigos || {};
  if (typeof datos !== 'object' || Array.isArray(datos)) {
    return res.status(400).json({ error: 'Formato no valido' });
  }
  codigos = datos;
  guardarCodigos();
  return res.json({ ok: true, cantidad: Object.keys(codigos).length });
});

app.get('/', (req, res) => {
  res.send('Servidor FarmeandoAuraCBA funcionando!');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log('Servidor en puerto ' + PORT);
});
