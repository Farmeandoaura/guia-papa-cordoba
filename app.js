// Esperamos a que la página esté completamente cargada.
document.addEventListener("DOMContentLoaded", function () {

    // Buscamos el espacio donde aparecerá el mapa.
    const contenedorMapa = document.getElementById("mapa");

    // Si no existe el espacio del mapa, detenemos el código.
    if (!contenedorMapa) {
        return;
    }

    // Creamos el mapa centrado en la ciudad de Córdoba.
    const mapa = L.map("mapa").setView([-31.4167, -64.1833], 14);

    // Cargamos el mapa base de OpenStreetMap.
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(mapa);

    // Punto de inicio aproximado del recorrido.
    const inicio = [-31.4055, -64.1955];

    // Punto final aproximado del recorrido.
    const final = [-31.4245, -64.1815];

    // Agregamos el marcador de inicio.
    L.marker(inicio)
        .addTo(mapa)
        .bindPopup("<strong>Inicio del recorrido</strong><br>Av. Colón y Santa Fe");

    // Agregamos el marcador de llegada.
    L.marker(final)
        .addTo(mapa)
        .bindPopup("<strong>Final del recorrido</strong><br>Av. Hipólito Yrigoyen y Montevideo");

    // Dibujamos una línea orientativa entre los dos puntos.
    L.polyline([
        inicio,
        [-31.4100, -64.1900],
        [-31.4160, -64.1850],
        final
    ], {
        color: "#0756a5",
        weight: 5,
        opacity: 0.8
    }).addTo(mapa);

});
// Conectar botón de Mercado Pago con servidor seguro
const botonPagar = document.getElementById('botonPagar');
const mensaje = document.getElementById('mensaje');

if (botonPagar) {
  botonPagar.addEventListener('click', async () => {
    mensaje.textContent = 'Generando link seguro de Mercado Pago...';
    botonPagar.disabled = true;

    try {
  const respuesta = await fetch('https://guia-papa-cordoba.onrender.com/crear-preferencia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });

      const datos = await respuesta.json();

      if (datos.init_point) {
        mensaje.textContent = '¡Link generado! Te redirigimos a Mercado Pago...';
        window.location.href = datos.init_point;
      } else {
        mensaje.textContent = 'Error: ' + (datos.error || 'no se pudo crear la preferencia');
        botonPagar.disabled = false;
      }
    } catch (error) {
      mensaje.textContent = 'Error de conexión. Asegurate que la terminal de node esté prendida con injected env (2).';
      botonPagar.disabled = false;
      console.error(error);
    }
  });
}