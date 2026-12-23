# Backlog

1. Definición del stack.
2. Como viajero, quiero cargar a mano la cotización de pesos a real, para saber cuánto me cuesta en pesos pagar con los reales que cambié allá.
3. Como viajero, quiero cargar a mano la cotización de dólar a real, para saber cuánto me cuesta pagar con dólar billete. Requires: #2
4. Como viajero, quiero ver los medios del más barato al más caro, para elegir rápido con cuál pagar. Requires: #3
5. Como viajero, quiero ver el costo estimado con tarjeta pagada en pesos con cotización automática, para compararlo con el efectivo. Requires: #2
6. Como viajero, quiero comparar el costo estimado del débito en dólares con Banco del Chaco y con Cocos, para saber qué tarjeta usar. Requires: #2
7. Como viajero, quiero comparar el costo de Pix en Mercado Pago, Cocos, Belo, Lemon y Fiwind, para saber con qué app pagar. Requires: #2
8. Como viajero, quiero usar la calculadora sin internet con las últimas cotizaciones obtenidas, para decidir aunque no tenga señal. Requires: #5
9. Como viajero, quiero elegir si mis dólares se valúan a oficial, MEP o blue, para comparar según lo que me cuesta conseguirlos. Requires: #3, #6
10. Como viajero, quiero que me avise si otra app de Pix tiene mejor cotización que las mías, para decidir si me conviene usarla. Requires: #7
11. Como viajero, quiero ver el costo de pagar Pix desde mis dólares en Cocos, para saber si me conviene más que Pix en pesos o la tarjeta. Requires: #6, #7
12. Como viajero, quiero leer el resultado de un vistazo y cargar los datos con una mano, para decidir rápido mientras estoy pagando. Requires: #4
    - Orden: hacerla justo después de la #4, antes de la #5.
    - Diseño: usar la skill `frontend-design`. Los estilos van en `styles.css`, sin librerías, y el archivo se agrega a la lista de `sw.js`.
13. Como viajero, quiero reconocer cada medio por su logo y ver cuánto más cuesta que el más barato, para elegir sin leer toda la lista. Requires: #4, #12
