# 12. Diseño para usar con una mano

## Story
Como viajero, quiero leer el resultado de un vistazo y cargar los datos con una mano, para decidir rápido mientras estoy pagando.

## Acceptance criteria
- [ ] Dado que ya cargué las cotizaciones, cuando abro la app y escribo el monto, entonces veo el medio más barato y su costo destacados sobre los demás, sin desplazar la pantalla y con el teclado abierto.
- [ ] Dado que sostengo el celular con una mano, cuando toco cualquier campo con el pulgar, entonces acierto sin ampliar la pantalla y se abre el teclado numérico.
- [ ] Dado que ya hay un monto escrito, cuando toco el campo del monto y escribo otro, entonces el nuevo reemplaza al anterior sin que tenga que borrarlo.
- [ ] Dado que ya abrí la app una vez con internet, cuando la abro sin conexión, entonces la veo con el mismo diseño.

## Plan
- Orden de la pantalla: primero el monto, después los medios ordenados y al final las cotizaciones, porque el monto cambia en cada pago y las cotizaciones no.
- Resultado: el medio más barato se destaca por tamaño y posición, no solo por color. Si ningún medio tiene costo, no se destaca ninguno.
- Diseño: con la skill `frontend-design`, una propuesta visual para aprobar antes de escribir código. Texto grande, contraste alto y campos amplios.
- Estilos: en `styles.css`, sin librerías ni fuentes externas, y agregado a la lista de archivos de `sw.js` para que funcione sin internet.
- Verificación: los tests actuales de cálculo, orden y avisos siguen pasando. La lectura, el pulgar y el teclado se comprueban a mano en un celular real.

## Out of scope
- Tarjeta (#5), débito (#6) y Pix (#7).
- Modo oscuro.
- Cambiar los cálculos, el orden de los medios o los textos de los avisos.
- Ocultar las cotizaciones o moverlas a otra pantalla.
