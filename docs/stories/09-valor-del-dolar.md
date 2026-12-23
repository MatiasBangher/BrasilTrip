# 9. Valor de mis dólares

## Story
Como viajero, quiero elegir si mis dólares se valúan a oficial, MEP o blue, para comparar según lo que me cuesta conseguirlos.

## Acceptance criteria
- [ ] Dado que el dólar oficial está a 1.500 pesos, el MEP a 1.600 y el blue a 1.700, que la cotización del Banco Central de Brasil es de 5 reales por dólar, que cargué 5 reales por dólar billete y que nunca elegí un tipo de dólar, cuando escribo un monto de 12,50 reales, entonces el dólar billete se valúa a blue ($ 4.250) y el débito de Banco del Chaco a MEP ($ 4.000).
- [ ] Dado que veo esos costos, cuando elijo oficial para el dólar billete, entonces su costo pasa a $ 3.750 y la lista se reordena, sin que cambien los débitos, la tarjeta en pesos ni Pix.
- [ ] Dado que elegí cómo valuar mis dólares, cuando cierro la app y la vuelvo a abrir, con o sin internet, entonces mis elecciones siguen puestas.
- [ ] Dado que veo el costo de un medio que usa mis dólares, cuando miro su detalle, entonces veo qué tipo de dólar se usó y de qué fecha es.

## Plan
- Pantalla: dos selectores, uno para el dólar billete y otro para el débito, con oficial, MEP y blue. El campo "Pesos por 1 dólar" desaparece, porque ese valor pasa a ser automático.
- Cotizaciones: se suma el dólar blue (venta) a las consultas actuales, con la misma validación, el mismo guardado y la misma marca "Sin actualizar".
- Cálculo: las fórmulas no cambian, solo el valor del dólar que reciben. El selector del débito vale para Banco del Chaco y Cocos.
- Fallas: si falta el tipo de dólar elegido, solo quedan sin costo los medios que lo usan. No se reemplaza por otro tipo sin avisar.
- Tests: los que hoy escriben los pesos por dólar pasan a usar la cotización automática, con los mismos casos de cálculo, orden y redondeo.

## Out of scope
- Cargar a mano un valor propio del dólar.
- Un selector distinto para cada tarjeta de débito.
- Otros tipos de dólar, como cripto o contado con liquidación.
- Pagar Pix desde dólares en Cocos (#11).
