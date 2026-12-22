# 4. Medios ordenados por costo

## Story
Como viajero, quiero ver los medios del más barato al más caro, para elegir rápido con cuál pagar.

## Acceptance criteria
- [ ] Dado que cargué 280 pesos por real, 5 reales por dólar y 1.500 pesos por dólar, cuando escribo un monto de 12,50 reales, entonces veo una lista con reales en efectivo ($ 3.500) primero y dólar billete ($ 3.750) después.
- [ ] Dado que veo esa lista, cuando cambio los pesos por dólar a 1.300, entonces dólar billete ($ 3.250) pasa al primer lugar sin que tenga que hacer nada más.
- [ ] Dado que a un medio le falta una cotización o tiene una inválida, cuando miro la lista, entonces ese medio aparece después de los que tienen costo, con su nombre y el dato que debo corregir.
- [ ] Dado que falta el monto o es inválido, cuando miro la pantalla, entonces no veo ningún costo y el aviso "Escribe un monto mayor que cero." aparece una sola vez.

## Plan
- Pantalla: una única lista ordenada reemplaza los dos resultados separados de hoy, y el aviso del monto se muestra una sola vez, fuera de los medios.
- Medios: cada uno aporta su nombre y su costo, o el aviso de lo que falta. Así se unifica la lógica que hoy está repetida para efectivo y dólar.
- Orden: por costo exacto, antes de redondear. En caso de empate, o si faltan datos, se mantiene el orden actual: reales y después dólar.
- Cálculo y datos: las fórmulas, el redondeo y las cotizaciones guardadas no cambian.
- Tests: el orden se prueba con tests propios, y los de pantalla se adaptan a la lista sin dejar de comprobar lo que ya comprueban, salvo el aviso del monto repetido en cada medio.

## Out of scope
- Agregar medios de pago: tarjeta (#5), débito en dólares (#6) y Pix (#7).
- Mostrar cuánto se ahorra entre un medio y otro.
- Filtrar u ocultar medios, o cambiar el orden a mano.
