# 2. Cotización de pesos a real

## Story
Como viajero, quiero cargar a mano la cotización de pesos a real, para saber cuánto me cuesta en pesos pagar con los reales que cambié allá.

## Acceptance criteria
- [ ] Dado que cargué una cotización de 280 pesos por real, cuando escribo un monto de 12,50 reales, entonces veo que pagar con reales en efectivo me cuesta $ 3.500.
- [ ] Dado que cargué una cotización, cuando cierro la app y la vuelvo a abrir, con o sin internet, entonces la cotización sigue cargada y puedo cambiarla.
- [ ] Dado que falta la cotización o el monto, o que alguno no es un número mayor que cero, cuando miro el resultado, entonces no veo ningún costo y la app me indica qué dato corregir.

## Plan
- Pantalla: un campo para la cotización (pesos por 1 real), otro para el monto en reales y el costo debajo, que se actualiza al escribir.
- Cálculo: monto por cotización, separado de la pantalla y con tests propios. El costo se muestra redondeado, sin centavos.
- Números: la coma y el punto valen como decimal, salvo un punto seguido de tres cifras, que separa miles (1.500 es mil quinientos). Solo se aceptan formatos válidos, como 280, 12,50, 12.50, 1.500 o 1.500,50; los demás se rechazan, por ejemplo 0.500, .500, 1000.500, 1.50.000, 1,234.567, 1e3 o 0x10.
- Datos: solo se guarda la cotización, en cada dispositivo. El monto empieza vacío al abrir la app.
- Offline: todo lo nuevo se guarda en el celular junto con la pantalla actual.

## Out of scope
- Cotización de dólar a real (#3).
- Lista ordenada de medios de pago (#4).
- Cotizaciones automáticas (#5).
- Historial de cotizaciones o promedio entre varios cambios.
