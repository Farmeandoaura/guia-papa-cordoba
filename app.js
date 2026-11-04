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