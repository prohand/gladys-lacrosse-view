# LaCrosse View

Lleve sus sensores y estaciones meteorológicas LaCrosse View a Gladys: temperatura, humedad, presión atmosférica, viento, lluvia y sondas de fuga de agua, leídos desde la nube de LaCrosse.

## Antes de empezar

- Sus sensores deben estar ya configurados en la aplicación móvil **LaCrosse View**, con una pasarela LaCrosse o una estación conectada que envíe sus lecturas a la nube.
- Necesita el correo y la contraseña de su cuenta LaCrosse View. No existe API local: Gladys necesita Internet para leer los sensores.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **LaCrosse View** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Correo electrónico** y **Contraseña**: los de la aplicación LaCrosse View.
- **Ubicación** (opcional): el nombre de la ubicación LaCrosse View a importar, por ejemplo `Casa`. Déjelo vacío para importar los sensores de todas las ubicaciones.
- **Intervalo de actualización (s)**: frecuencia de lectura de cada sensor en la nube (120 s por defecto, 60 s como mínimo). Los propios sensores LaCrosse envían una nueva lectura cada pocos minutos.
- **Sin conexión tras (min)**: un sensor sin nueva lectura durante este tiempo se considera sin conexión (60 min por defecto).

Guarde y haga clic en **Probar la conexión**: el mensaje indica cuántos sensores se encontraron, o por qué falló el inicio de sesión.

## Dispositivos

Abra la pestaña **Descubrimiento** y añada los sensores que desee. Cada sensor se convierte en un dispositivo con una función por cada medida que ofrece:

| Medida LaCrosse                                                       | Función de Gladys                   |
| --------------------------------------------------------------------- | ----------------------------------- |
| Temperatura, índice de calor, sensación térmica, sensación por viento | Temperatura (°C o °F)               |
| Humedad                                                               | Humedad (%)                         |
| Presión atmosférica                                                   | Presión (hPa)                       |
| Velocidad / dirección del viento                                      | Velocidad (km/h o mph) / ángulo (°) |
| Lluvia                                                                | Precipitación (mm o pulgadas)       |
| Sonda húmedo/seco                                                     | Fuga de agua (binaria)              |

Las unidades son las elegidas en la aplicación LaCrosse View cuando se añade el dispositivo. Una lectura más antigua que el plazo sin conexión no se publica: un valor viejo nunca parece nuevo.

## Escenas y paneles

**Disparadores de escena**

- **Sensor LaCrosse sin conexión**: un sensor no ha enviado ninguna lectura nueva en el tiempo configurado (pila agotada, fuera de alcance…). Filtro por sensor, o vacío para cualquiera. Variables: nombre del sensor, minutos sin lectura.
- **Sensor LaCrosse de nuevo en línea**: un sensor sin conexión vuelve a enviar lecturas. Variable: nombre del sensor.
- **Conexión con la nube LaCrosse View perdida**: la cuenta ya no se puede leer. Filtro por motivo (inicio de sesión rechazado, nube inaccesible). Variables: motivo, mensaje de error.

Para reaccionar a un valor (demasiado calor, agua detectada…), use el disparador estándar «estado del dispositivo» sobre la función.

**Acción de escena**

- **Actualizar los sensores LaCrosse**: lee ahora un sensor, o todos. Salidas: sensores leídos, en línea y sin conexión.

**Widget de panel**

- **Sensores LaCrosse View**: sin sensor elegido, una fila por sensor con su temperatura y humedad (o «Sin conexión», o el estado de la sonda de fuga); con un sensor elegido, sus medidas en directo, su estado, la antigüedad de su última lectura, su modelo y su ubicación. El botón **Actualizar** lee los sensores al momento.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-lacrosse-view/issues).
