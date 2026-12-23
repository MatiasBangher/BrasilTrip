# 6. Débito en dólares

## Story
Como viajero, quiero comparar el costo estimado del débito en dólares con Banco del Chaco y con Cocos, para saber qué tarjeta usar.

## Acceptance criteria
- [ ] Dado que hay internet, el dólar MEP está a 1.500 pesos, la cotización del Banco Central de Brasil es de 5 reales por dólar y cargué 2% de comisión de Cocos, cuando escribo un monto de 12,50 reales, entonces veo en la lista ordenada el débito de Banco del Chaco a $ 3.750 y el de Cocos a $ 3.825.
- [ ] Dado que nunca cargué la comisión de Cocos, cuando abro la app, entonces el campo ya muestra 3 y el detalle de Cocos indica que esa comisión está sin confirmar.
- [ ] Dado que cargué la comisión de Cocos, cuando cierro la app y la vuelvo a abrir, entonces sigue cargada, puedo cambiarla y ya no aparece como sin confirmar.
- [ ] Dado que veo esos costos, cuando miro el detalle de cada uno, entonces veo que es estimado, la comisión considerada y de qué fecha es cada cotización usada.
- [ ] Dado que borré la comisión de Cocos, que no es un número válido o que no se pudo obtener una cotización, cuando miro la lista, entonces solo los medios que necesitan ese dato aparecen sin costo y con un aviso, después de los que tienen costo.

## Plan
- Cotizaciones: se suma el dólar MEP (venta) a las consultas actuales, con la misma validación. La PTAX se consulta una sola vez para las tres tarjetas.
- Cálculo: monto dividido por la PTAX y multiplicado por el MEP, más la comisión de cada tarjeta. No lleva el 30% de percepción.
- Comisiones: la de Cocos es un campo guardado en el dispositivo, con 3% inicial y que acepta 0. La de Banco del Chaco es fija en 0%, porque su tarifario no lista ninguna para compras en el exterior.
- Pantalla: dos medios nuevos con su detalle. Cada uno falla por separado: si falta el MEP, la tarjeta en pesos sigue mostrando su costo.
- Tests: respuestas simuladas, con cada cotización fallando por separado.

## Out of scope
- Elegir entre oficial, MEP o blue (#9).
- Usar las últimas cotizaciones sin internet (#8).
- Extracciones en cajeros y pagos con saldo en pesos.
- Editar la comisión de Banco del Chaco.
