# 3. Cotización de dólar a real

## Story
Como viajero, quiero cargar a mano la cotización de dólar a real, para saber cuánto me cuesta en pesos pagar con dólar billete.

## Acceptance criteria
- [ ] Dado que cargué 5 reales por dólar y 1.500 pesos por dólar, cuando escribo un monto de 12,50 reales, entonces veo que pagar con dólar billete me cuesta $ 3.750, además del costo con reales en efectivo si cargué su cotización.
- [ ] Dado que cargué las cotizaciones del dólar, cuando cierro la app y la vuelvo a abrir, con o sin internet, entonces siguen cargadas y puedo cambiarlas.
- [ ] Dado que a un medio de pago le falta una cotización o tiene una inválida, cuando miro los resultados, entonces no veo el costo de ese medio, la app me indica qué dato corregir y sigo viendo el costo del otro si sus datos están bien.

## Plan
- Pantalla: dos campos nuevos, "Reales por 1 dólar" y "Pesos por 1 dólar", y un segundo resultado debajo del actual.
- Cálculo: monto dividido por los reales por dólar y multiplicado por los pesos por dólar, separado de la pantalla y con tests propios.
- Errores: cada medio muestra su costo o su aviso por separado. Hoy un solo dato faltante oculta todo el resultado.
- Números: mismas reglas de formato y redondeo que la historia 2. Se redondea solo el resultado final.
- Datos: las dos cotizaciones nuevas se guardan en cada dispositivo, igual que la actual.

## Out of scope
- Ordenar los medios del más barato al más caro (#4).
- Obtener automáticamente el valor del dólar (#5) y elegir entre oficial, MEP o blue (#9).
- Pago con débito en dólares (#6).
