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
$accion = New-ScheduledTaskAction -Execute "cmd.exe" `
  -Argument "/c `"`"$node`" src\actualizar.js >> `"$log`" 2>&1`"" `
  -WorkingDirectory $carpeta
$disparador = New-ScheduledTaskTrigger -Daily -At $Hora
# Si la PC estaba apagada a esa hora, la corre apenas se prende.
$opciones = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)

Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparador -Settings $opciones -Force | Out-Null
Write-Host "Listo: '$nombre' corre todos los días a las $Hora. Log en $log"
