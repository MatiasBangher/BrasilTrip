# 8. Sin internet con las últimas cotizaciones

## Story
Como viajero, quiero usar la calculadora sin internet con las últimas cotizaciones obtenidas, para decidir aunque no tenga señal.

## Acceptance criteria
- [ ] Dado que abrí la app con internet cuando el dólar oficial estaba a 1.500 pesos, la cotización del Banco Central de Brasil era de 5 reales por dólar y un real costaba 312 pesos en Cocos, cuando la abro sin conexión y escribo un monto de 12,50 reales, entonces veo en la lista ordenada Pix de Cocos a $ 3.900 y la tarjeta en pesos a $ 4.875.
- [ ] Dado que un costo usa una cotización guardada, cuando miro su detalle, entonces veo que está sin actualizar y de qué fecha es, aunque tenga más de 24 horas.
- [ ] Dado que la app muestra cotizaciones guardadas, cuando llegan las nuevas, entonces los costos y el orden se actualizan y la marca desaparece solo en los medios que se actualizaron.
- [ ] Dado que la app quedó abierta, cuando vuelvo a ella o el celular recupera la conexión, entonces consulta las cotizaciones otra vez sin que tenga que cerrarla.

## Plan
- Guardado: cada vez que llega una cotización válida y vigente, se guarda en el dispositivo con su fecha.
- Apertura y regreso: la app muestra enseguida las guardadas, marcadas como sin actualizar, y las reemplaza cuando llegan las nuevas. Así tampoco hay que esperar si la señal es mala.
- Antigüedad: sin conexión, una cotización guardada se muestra con la marca, sin importar su edad. Si la propia fuente entrega una de más de 24 horas, sigue sin mostrarse, como hoy.
- Fallas: cada fuente se trata por separado. Si nunca se obtuvo una cotización, sigue el aviso actual.
- Tests: reabrir sin conexión, con más de 24 horas, con una sola fuente fallando y con datos guardados dañados. El modo avión se comprueba a mano en un celular real.

## Out of scope
- Historial de cotizaciones: solo se guarda la última de cada fuente.
- Actualizar las cotizaciones con la app cerrada.
- Cambiar las cotizaciones que se cargan a mano, que ya funcionan sin internet.
