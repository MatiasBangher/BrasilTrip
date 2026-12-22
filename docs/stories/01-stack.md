# 1. Definición del stack

## Story
Como viajero, quiero abrir la app en el celular con o sin internet, para que mi familia y yo podamos usarla durante el viaje.

## Acceptance criteria
- [ ] Dado un celular con internet, cuando abro el enlace de la app, entonces veo la pantalla inicial de BrasilTrip adaptada al celular, sin crear una cuenta.
- [ ] Dado un celular donde instalé la app y la abrí una vez con internet, cuando la abro desde su ícono sin conexión, entonces veo la misma pantalla inicial.
- [ ] Dado el proyecto recién descargado, cuando ejecuto un único comando, entonces corren los tests automáticos y veo si pasan o fallan.

## Plan
- Interfaz: una página con HTML, CSS y JavaScript puros, sin framework ni compilación.
- Offline: un service worker guarda la app en el celular, y un manifiesto permite agregarla a la pantalla de inicio.
- Datos: localStorage en cada dispositivo, desde la historia que guarde la primera cotización.
- Tests: el runner incluido en Node, sin dependencias. Los cálculos van separados de la pantalla para poder probarlos.
- Publicación: GitHub Pages desde la rama principal. El modo sin conexión se verifica en un celular real.

## Out of scope
- Ingresar montos o cotizaciones (#2 en adelante).
- Obtener cotizaciones automáticas (#5) y usarlas sin internet (#8).
- Tests automáticos de la interfaz en un navegador.

## Suggestions (your call)
- Agregar la app a la pantalla de inicio en los iPhone: Safari puede borrar los datos de un sitio tras 7 días de uso del navegador sin interactuar con ese sitio. Según WebKit, no se espera ese borrado en las apps instaladas.
