# Removes Knowledge Base from this computer, and asks separately about what it kept. What it kept goes to the Recycle Bin, so it can be put back.
# It never touches GitHub, the team chat, or the Knowledge Base in the kb folder.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $PSScriptRoot; $data = Join-Path $env:APPDATA 'Knowledge Base'
$program = Join-Path $here 'Knowledge Base.exe'; $remover = Join-Path $here 'Uninstall Knowledge Base.exe'
if (-not (Test-Path -LiteralPath $program) -or -not (Test-Path -LiteralPath $remover)) { Write-Host 'Run the one inside Knowledge Base.'; exit 1 }
if (Get-Process -Name 'Knowledge Base' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $program }) { Write-Host 'Knowledge Base is open. Close it, then run this again. Nothing was removed.'; exit 1 }

Write-Host 'This removes Knowledge Base from this computer.'
if ((Read-Host 'Type yes to go ahead') -cne 'yes') { Write-Host 'Nothing was removed.'; exit 0 }
Start-Process -FilePath $remover -ArgumentList '/S' -Wait
for ($i = 0; $i -lt 60 -and (Test-Path -LiteralPath $program); $i++) { Start-Sleep -Seconds 1 }
if (Test-Path -LiteralPath $program) { Write-Host 'It could not be removed. Try Windows Settings, Apps.'; exit 1 }
Write-Host 'The app is removed.'

function Count($name) { $at = Join-Path $data $name; if (Test-Path -LiteralPath $at) { @(Get-ChildItem -LiteralPath $at -Force).Count } else { 0 } }
if ((Test-Path -LiteralPath $data) -and -not ((Get-Item -LiteralPath $data -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  $waiting = 0; try { $waiting = @((Get-Content -LiteralPath (Join-Path $data 'team.json') -Raw -Encoding UTF8 | ConvertFrom-Json).waiting).Count } catch { }
  Write-Host ''; Write-Host 'It also kept these on this computer:'
  Write-Host "  $(Count 'chats') chats"; Write-Host "  $(Count 'drafts') drafts nobody approved"; Write-Host "  $waiting team messages not sent"; Write-Host '  your settings, connections and keys'
  if (Test-Path -LiteralPath (Join-Path $data 'chat-key.enc')) { Write-Host '  the key to your private messages. Without it, the ones sent to this computer cannot be opened again' }
  Write-Host ''; Write-Host 'Keep them, and they are there if you install the app again.'
  if ((Read-Host 'Type remove to put them in the Recycle Bin as well, or press Enter to keep them') -ceq 'remove') {
    Add-Type -AssemblyName Microsoft.VisualBasic
    try { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($data, 'OnlyErrorDialogs', 'SendToRecycleBin'); Write-Host 'They are in the Recycle Bin.' } catch { Write-Host 'They could not be moved, so they are still here.' }
  } else { Write-Host 'They were kept.' }
}
Write-Host ''; Write-Host 'Everything on GitHub is as it was. So is the Knowledge Base in your kb folder.'
