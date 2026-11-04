require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { MercadoPagoConfig, Preference } = require('mercadopago');

const app = express();
app.use(cors());
app.use(express.json());

console.log('Iniciando servidor...');

const accessToken = process.env.MP_ACCESS_TOKEN;
if (!accessToken) {
  console.error('Falta MP_ACCESS_TOKEN en .env');
}

const client = new MercadoPagoConfig({ accessToken: accessToken || 'TEST-123' });

app.post('/crear-preferencia', async (req, res) => {
  try {
    const preference = new Preference(client);
    const result = await preference.create({
      body: {
        items: [
          {
            title: 'Aporte voluntario - Guia Papa Leon XIV Cordoba',
            quantity: 1,
            unit_price: 2500,
            currency_id: 'ARS'
          }
        ],
        back_urls: {
          success: 'https://farmeandoaura.github.io/guia-papa-cordoba/',
          failure: 'https://farmeandoaura.github.io/guia-papa-cordoba/',
          pending: 'https://farmeandoaura.github.io/guia-papa-cordoba/'
        },
        auto_return: 'approved'
      }
    });
    res.json({ id: result.id, init_point: result.init_point });
  } catch (error) {
    console.error('Error MP:', error.message);
    res.status(500).json({ error: 'Error al crear preferencia', detalle: error.message });
  }
});

app.get('/', (req, res) => {
  res.send('Servidor de Guia Papa funcionando!');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  console.log('Deja esta terminal abierta, no la cierres');
});