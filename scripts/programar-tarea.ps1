# Crea (o reemplaza) una tarea del Programador de tareas de Windows que corre
# "npm run actualizar" todos los días a la hora indicada. No necesita permisos de administrador.
#   powershell -ExecutionPolicy Bypass -File scripts\programar-tarea.ps1            (todos los días 7:00)
#   powershell -ExecutionPolicy Bypass -File scripts\programar-tarea.ps1 -Hora 06:30
#   powershell -ExecutionPolicy Bypass -File scripts\programar-tarea.ps1 -Quitar    (la borra)
#   powershell -ExecutionPolicy Bypass -File scripts\programar-tarea.ps1 -DesdePC   (12:00: solo los bancos que atienden
#                                                                                  únicamente desde Argentina, ver src\desde-pc.js)
param(
  [string]$Hora,
  [switch]$DesdePC,
  [switch]$Quitar
)

$nombre = if ($DesdePC) { "Promos - desde la PC" } else { "Promos - actualizar" }
if (-not $Hora) { $Hora = if ($DesdePC) { "12:00" } else { "07:00" } }
if ($Quitar) {
  Unregister-ScheduledTask -TaskName $nombre -Confirm:$false
  Write-Host "Tarea '$nombre' borrada."
  return
}

$carpeta = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node).Source
$log = Join-Path $carpeta "actualizar.log"
# El propio actualizar.js escribe el log y lo rota al pasar 1 MB.
$accion = New-ScheduledTaskAction -Execute $node -Argument "src\actualizar.js --log actualizar.log" -WorkingDirectory $carpeta
$disparador = New-ScheduledTaskTrigger -Daily -At $Hora
if ($DesdePC) {
  # conhost --headless: corre sin abrir una ventana. El log queda en desde-pc.log.
  $log = Join-Path $carpeta "desde-pc.log"
  $accion = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\conhost.exe" -Argument "--headless `"$node`" src\desde-pc.js" -WorkingDirectory $carpeta
}
# Si la PC estaba apagada a esa hora, la corre apenas se prende.
$opciones = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RunOnlyIfNetworkAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 4)

Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparador -Settings $opciones -Force | Out-Null
Write-Host "Listo: '$nombre' corre todos los días a las $Hora. Log en $log"
