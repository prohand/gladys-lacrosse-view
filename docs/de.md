# LaCrosse View

Holen Sie Ihre LaCrosse View Wettersensoren und -stationen in Gladys: Temperatur, Luftfeuchtigkeit, Luftdruck, Wind, Regen und Wasserleck-Sonden, aus der LaCrosse-Cloud gelesen.

## Bevor Sie beginnen

- Ihre Sensoren müssen bereits in der mobilen App **LaCrosse View** eingerichtet sein, mit einem LaCrosse-Gateway oder einer vernetzten Station, die ihre Messwerte in die Cloud sendet.
- Sie benötigen die E-Mail und das Passwort Ihres LaCrosse View-Kontos. Es gibt keine lokale API: Gladys braucht eine Internetverbindung, um die Sensoren zu lesen.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **LaCrosse View** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration:

- **E-Mail** und **Passwort**: die der LaCrosse View-App.
- **Standort** (optional): der Name des zu importierenden LaCrosse View-Standorts, z. B. `Zuhause`. Leer lassen, um die Sensoren aller Standorte zu importieren.
- **Aktualisierungsintervall (s)**: wie oft jeder Sensor aus der Cloud gelesen wird (standardmäßig 120 s, mindestens 60 s). Die LaCrosse-Sensoren selbst senden alle paar Minuten einen neuen Messwert.
- **Offline nach (Min.)**: Ein Sensor ohne neue Messung seit dieser Zeit gilt als offline (standardmäßig 60 Min.).

Speichern Sie und klicken Sie auf **Verbindung testen**: Die Meldung nennt die Anzahl der gefundenen Sensoren oder den Grund für die fehlgeschlagene Anmeldung.

## Geräte

Öffnen Sie den Reiter **Erkennung** und fügen Sie die gewünschten Sensoren hinzu. Jeder Sensor wird zu einem Gerät mit einer Funktion pro unterstützter Messung:

| LaCrosse-Messung                                       | Gladys-Funktion                              |
| ------------------------------------------------------ | -------------------------------------------- |
| Temperatur, Hitzeindex, gefühlte Temperatur, Windchill | Temperatur (°C oder °F)                      |
| Luftfeuchtigkeit                                       | Luftfeuchtigkeit (%)                         |
| Luftdruck                                              | Druck (hPa)                                  |
| Windgeschwindigkeit / Windrichtung                     | Geschwindigkeit (km/h oder mph) / Winkel (°) |
| Regen                                                  | Niederschlag (mm oder Zoll)                  |
| Nass/Trocken-Sonde                                     | Wasserleck (binär)                           |

Die Einheiten sind die in der LaCrosse View-App gewählten, zum Zeitpunkt des Hinzufügens. Ein Messwert, der älter als die Offline-Verzögerung ist, wird nicht veröffentlicht: Ein alter Wert sieht nie neu aus.

## Szenen und Dashboards

**Szenen-Auslöser**

- **LaCrosse-Sensor offline**: Ein Sensor hat in der eingestellten Zeit keine neue Messung gesendet (Batterie leer, außer Reichweite…). Filter auf einen Sensor, oder leer für jeden. Variablen: Sensorname, Minuten ohne Messung.
- **LaCrosse-Sensor wieder online**: Ein Offline-Sensor sendet wieder Messungen. Variable: Sensorname.
- **Verbindung zur LaCrosse View-Cloud verloren**: Das Konto kann nicht mehr gelesen werden. Filter auf den Grund (Anmeldung abgelehnt, Cloud nicht erreichbar). Variablen: Grund, Fehlermeldung.

Um auf einen Wert zu reagieren (zu heiß, Wasser erkannt…), verwenden Sie den Standard-Auslöser „Gerätezustand“ auf der Funktion.

**Szenen-Aktion**

- **LaCrosse-Sensoren aktualisieren**: liest jetzt einen Sensor oder alle. Ausgaben: gelesene, Online- und Offline-Sensoren.

**Dashboard-Widget**

- **LaCrosse View-Sensoren**: ohne gewählten Sensor eine Zeile pro Sensor mit Temperatur und Luftfeuchtigkeit (oder „Offline“ bzw. dem Leckzustand); mit gewähltem Sensor seine Messwerte live, sein Status, das Alter der letzten Messung, Modell und Standort. Die Schaltfläche **Aktualisieren** liest die Sensoren sofort.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-lacrosse-view/issues).
