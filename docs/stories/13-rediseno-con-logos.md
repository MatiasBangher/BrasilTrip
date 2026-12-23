# 13. Rediseño con logos

## Story
Como viajero, quiero reconocer cada medio por su logo y ver cuánto más cuesta que el más barato, para elegir sin leer toda la lista.

## Acceptance criteria
- [x] Dado que hay costos, cuando miro la lista, entonces cada medio tiene su logo, su costo y la diferencia con el más barato.
- [x] Dado que una cotización es guardada, cuando miro la lista, entonces dice "Sin actualizar" sin abrir nada.
- [x] Dado que ya abrí la app una vez con internet, cuando la abro sin conexión, entonces veo los logos y la misma tipografía.

## Plan
- Logos: los íconos oficiales de cada app, guardados en `logos/`. Los billetes y la tarjeta son dibujos propios.
- Las fechas y fuentes se muestran con el botón "Ver fechas y fuentes".
- Los cálculos, el orden y los avisos no cambian.

## Out of scope
- Modo oscuro.
- Logos de las apps que solo aparecen en el aviso de otra app de Pix.

## Notes
- Los logos son marcas de sus dueños y se usan solo para identificar cada medio.
