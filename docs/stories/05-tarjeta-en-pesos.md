# 5. Tarjeta pagada en pesos

## Story
Como viajero, quiero ver el costo estimado con tarjeta pagada en pesos con cotización automática, para compararlo con el efectivo.

## Acceptance criteria
- [ ] Dado que hay internet, el dólar oficial está a 1.500 pesos y la cotización del Banco Central de Brasil es de 5 reales por dólar, cuando escribo un monto de 12,50 reales, entonces la tarjeta aparece en la lista ordenada con un costo estimado de $ 4.875, sin que yo cargue ninguna cotización.
- [ ] Dado que veo el costo con tarjeta, cuando miro su detalle, entonces veo que es estimado, que incluye el 30% de percepción y de qué fecha es cada cotización usada.
- [ ] Dado que no se pudo obtener alguna de las dos cotizaciones, cuando miro la lista, entonces la tarjeta aparece sin costo y con un aviso, después de los medios que tienen costo, y los demás siguen funcionando.

## Plan
- Cotizaciones: al abrir la app se consultan el dólar oficial (venta) y la última PTAX publicada (venta). Se piden varios días de PTAX porque no hay cotización los fines de semana ni feriados.
- Cálculo: monto dividido por la PTAX, por el dólar oficial, por 1,30, separado de la pantalla y con tests propios.
- Pantalla: la tarjeta se suma como un medio más. Mientras llegan las cotizaciones muestra un aviso, y al llegar la lista se reordena.
- Offline: hoy la app guarda copia de todo lo que descarga y podría mostrar una cotización vieja sin avisar. Las cotizaciones quedan fuera de esa copia.
- Tests: usan respuestas simuladas, sin internet: correcta, con error, incompleta y sin respuesta.

## Out of scope
- Usar las últimas cotizaciones obtenidas cuando no hay internet (#8).
- Débito en dólares (#6) y Pix (#7).
- Elegir el tipo de dólar o cambiar el 30% desde la app (#9 trata solo el valor de tus dólares).
- Comisiones propias de cada banco.
