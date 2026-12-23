# 10. Aviso de mejor cotización de Pix

## Story
Como viajero, quiero que me avise si otra app de Pix tiene mejor cotización que las mías, para decidir si me conviene usarla.

## Acceptance criteria
- [ ] Dado que la mejor de mis apps es Cocos a 312 pesos por real y Saldo está a 300, cuando escribo un monto de 12,50 reales, entonces veo un aviso de que con Pix de Saldo pagaría $ 3.750, $ 150 menos que con Cocos, y la fecha y hora de esa cotización.
- [ ] Dado que ninguna otra app mejora al menos un 1% la mejor de las mías, cuando miro la pantalla, entonces no veo ningún aviso.
- [ ] Dado que la cotización de otra app es inválida, tiene más de 24 horas o está sin actualizar, cuando la app compara, entonces no la tiene en cuenta.

## Plan
- Cotizaciones: no hay consultas nuevas. La de Pix ya trae todas las apps, con su precio y fecha validados. "Las mías" son las cinco de la historia 7.
- Comparación: la mejor de las otras apps contra la mejor de las mías, separada de la pantalla y con tests propios. Solo entran cotizaciones actuales de ambos lados.
- Pantalla: un único aviso debajo de la lista, con la mejor alternativa. No entra en el orden ni se destaca como la más barata.
- Nombres: las apps conocidas se muestran con su nombre habitual. Una nueva aparece como la llama CriptoYa.
- Tests: sin alternativa mejor, diferencia justo por debajo y justo en el límite, cotizaciones vencidas, sin conexión y ninguna de mis apps con costo.

## Out of scope
- Elegir cuáles son mis apps o sumar la app sugerida a la lista.
- Mostrar más de una alternativa.
- Apps que solo cotizan desde dólares o cripto.
- Comprobar si la app sugerida acepta turistas, sus límites o sus comisiones.
- Notificaciones con la app cerrada.
