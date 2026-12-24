# Crea (o reemplaza) una tarea del Programador de tareas de Windows que corre
# "npm run actualizar" todos los días a la hora indicada. No necesita permisos de administrador.
#   powershell -ExecutionPolicy Bypass -File scripts\programar-tarea.ps1            (todos los días 7:00)
#   powershell -ExecutionPolicy Bypass -File scripts\programar-tarea.ps1 -Hora 06:30
#   powershell -ExecutionPolicy Bypass -File scripts\programar-tarea.ps1 -Quitar    (la borra)
param(
  [string]$Hora = "07:00",
  [switch]$Quitar
)

$nombre = "Promos - actualizar"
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
# Si la PC estaba apagada a esa hora, la corre apenas se prende.
$opciones = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 4)

Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparador -Settings $opciones -Force | Out-Null
Write-Host "Listo: '$nombre' corre todos los días a las $Hora. Log en $log"
