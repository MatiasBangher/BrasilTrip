# 11. Pix desde dólares en Cocos

## Story
Como viajero, quiero ver el costo de pagar Pix desde mis dólares en Cocos, para saber si me conviene más que Pix en pesos o la tarjeta.

## Acceptance criteria
- [ ] Dado que Cocos paga 4 reales por dólar en Pix, que un real cuesta 312 pesos en Cocos, que el dólar MEP está a 1.600 pesos y que la cotización del Banco Central de Brasil es de 5 reales por dólar, cuando escribo un monto de 12,50 reales, entonces veo en la lista ordenada Pix de Cocos en pesos ($ 3.900), el débito de Banco del Chaco ($ 4.000) y Pix de Cocos con dólares ($ 5.000).
- [ ] Dado que cambio el valor de mis dólares en cuenta, cuando miro la lista, entonces se actualizan Pix de Cocos con dólares y los dos débitos, pero no Pix en pesos.
- [ ] Dado que veo el costo de Pix de Cocos con dólares, cuando miro su detalle, entonces veo que es estimado, el tipo de dólar usado y de qué fecha es cada cotización.
- [ ] Dado que falta la cotización en dólares de Cocos o tiene más de 24 horas, cuando miro la lista, entonces solo ese medio aparece sin costo y con un aviso.

## Plan
- Cotizaciones: no hay consultas nuevas. La de Pix ya trae el valor en dólares de Cocos (`USD-BRL.bid`), y se le aplican la misma validación, el mismo límite de 24 horas y el mismo guardado sin conexión.
- Cálculo: monto dividido por los reales por dólar de Cocos y multiplicado por el valor de tus dólares. No suma la comisión de la tarjeta de Cocos, porque no hay datos de que se aplique a Pix.
- Pantalla: un medio más en la lista. El selector "Valor del dólar para débito" pasa a llamarse "Valor de tus dólares en cuenta", porque ahora también vale para Pix.
- Aviso de mejor app: sigue comparando solo cotizaciones en pesos. El valor en dólares de Cocos no debe entrar en esa comparación.
- Tests: cotización ausente, inválida, vencida y guardada, y el aviso de la historia 10 sin cambios.

## Out of scope
- Pix desde dólares en otras apps.
- Pix desde cripto.
- Comisiones o límites de Cocos que la cotización no incluya.
