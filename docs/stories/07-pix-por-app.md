# 7. Pix por app

## Story
Como viajero, quiero comparar el costo de Pix en Mercado Pago, Cocos, Belo, Lemon y Fiwind, para saber con qué app pagar.

## Acceptance criteria
- [ ] Dado que hay internet y un real cuesta 320 pesos en Mercado Pago, 312 en Cocos, 328 en Belo, 324 en Lemon y 316 en Fiwind, cuando escribo un monto de 12,50 reales, entonces veo Pix con cada app en la lista ordenada: Cocos $ 3.900, Fiwind $ 3.950, Mercado Pago $ 4.000, Lemon $ 4.050 y Belo $ 4.100.
- [ ] Dado que veo el costo de Pix con una app, cuando miro su detalle, entonces veo que es estimado y la fecha y hora de su cotización.
- [ ] Dado que la cotización de una app falta, es inválida o tiene más de 24 horas, cuando miro la lista, entonces esa app aparece sin costo y con un aviso que indica el motivo, después de los medios que tienen costo, y los demás siguen funcionando.

## Plan
- Preparación: antes de agregar las apps, los elementos de la lista se generan a partir de los datos de cada medio. Va en un commit aparte, con los tests en verde y sin cambiar lo que se ve.
- Cotizaciones: una sola consulta a CriptoYa (`https://criptoya.com/api/pix`) trae las cinco apps: `mercadopago`, `cocos`, `belopix`, `lemoncashpix` y `fiwind`. Se usa `BRL-ARS.ask`, y `time` viene en segundos.
- Validación: cada app se revisa por separado (precio, fecha y antigüedad), así un dato malo no afecta a las otras. El costo es monto por cotización, con el mismo redondeo que los demás medios.
- Offline: las cotizaciones de Pix también quedan fuera de la copia guardada en el celular, para no mostrar una vieja como actual.
- Tests: respuestas simuladas con una app ausente, una inválida, una vencida y la consulta completa fallando.

## Out of scope
- Avisar si otra app fuera de estas cinco tiene mejor cotización (#10).
- Pagar Pix desde dólares en Cocos (#11).
- Usar las últimas cotizaciones sin internet (#8).
- Comisiones o límites propios de cada app que la cotización no incluya.
- Elegir qué apps se muestran.
