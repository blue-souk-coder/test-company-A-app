# Only for GitHub's Windows computers: runs the uninstall and install commands for real, after updates.mjs has left a signed copy installed.
$ErrorActionPreference = 'Stop'; if (-not $env:GITHUB_ACTIONS) { throw "This is only for GitHub's computers" }
$app = "$env:LOCALAPPDATA\Programs\knowledge-base-app\Knowledge Base.exe"; $data = "$env:APPDATA\Knowledge Base"; $work = Join-Path $env:RUNNER_TEMP 'commands'
function Must($ok, $what) { if ($ok) { "yes  $what" } else { throw "NO   $what" } }
function Put($at, $text) { New-Item -ItemType Directory -Force (Split-Path $at) | Out-Null; [IO.File]::WriteAllText($at, $text) }
# After an update the app opens again by itself, and a slow computer takes its time. It counts as closed after twenty quiet seconds
function Close-App { $quiet = 0; for ($i = 0; $quiet -lt 20 -and $i -lt 120; $i++) { $open = @(Get-Process 'Knowledge Base' -ErrorAction SilentlyContinue); if ($open.Count) { $open | Stop-Process -Force -ErrorAction SilentlyContinue; $quiet = 0 } else { $quiet++ }; Start-Sleep 1 }; Must ($quiet -ge 20) 'The app is closed' }
Close-App

# Uninstall. Windows PowerShell, because that is the one everybody has
$decoys = "$HOME\kb\fernhill\README.md", "$env:APPDATA\Knowledge Base Beta\settings.json", "$HOME\Documents\chats\a.json"; foreach ($d in $decoys) { Put $d 'keep' }
# The app may still be letting go of its files
for ($i = 0; (Test-Path $data) -and $i -lt 30; $i++) { Get-Process 'Knowledge Base' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; Remove-Item $data -Recurse -Force -ErrorAction SilentlyContinue; if (Test-Path $data) { Start-Sleep 1 } }; Must (-not (Test-Path $data)) 'It starts clean'; Put "$data\chats\a.json" '{}'; Put "$data\team.json" '{"waiting":[{"id":"1"},{"id":"2"}]}'; Put "$data\chat-key.enc" 'x'
# This runs in PowerShell 7, whose own folders would confuse the older one it starts
$clean = 'set PSModulePath=&& powershell -NoProfile -ExecutionPolicy Bypass'
function Leave($words) { $in = "$work-in.txt"; [IO.File]::WriteAllText($in, $words); (cmd /c "$clean -File ""$(Split-Path $app)\resources\uninstall.ps1"" < ""$in"" 2>&1") -join "`n" }
$said = Leave "no`r`n"; $said; Must ((Test-Path $app) -and $said.Contains('Nothing was removed') -and -not $said.Contains('is open')) 'Anything but yes removes nothing'
Copy-Item (Split-Path $app) "$work-copy" -Recurse
$said = Leave "yes`r`n`r`n"; $said; Must (-not (Test-Path $app)) 'The app is removed'; Must ($said.Contains('1 chats') -and $said.Contains('2 team messages not sent') -and $said.Contains('They were kept')) 'It says what it kept, and keeps it'; Must (Test-Path "$data\chats\a.json") 'The chats are still there'

# Install, from a stand-in for GitHub's list, with the throwaway signature this computer was told to trust
New-Item -ItemType Directory -Force $work | Out-Null; $setup = (Get-ChildItem dist/two/*.exe)[0]; Copy-Item $setup.FullName $work
$feed = 'http://127.0.0.1:8799/'; ConvertTo-Json -Depth 5 -InputObject @(@{ draft = $false; assets = @(@{ name = $setup.Name; browser_download_url = "$feed$($setup.Name)" }) }) | Set-Content "$work/list.json"
$server = Start-Process node -PassThru -WindowStyle Hidden -ArgumentList 'scripts/serve.mjs', "`"$work`"", '8799'; Start-Sleep 2
function Come($publisher) {
  $t = [IO.File]::ReadAllText((Resolve-Path 'scripts/install.ps1')); foreach ($c in @("`$Publisher = ''", "`$Publisher = '$publisher'"), @('https://api.github.com/repos/blue-souk-coder/test-company-A-app/releases?per_page=20', "${feed}list.json"), @('https://github.com/blue-souk-coder/test-company-A-app/releases/download/', $feed)) { if (-not $t.Contains($c[0])) { throw "install.ps1 no longer holds $($c[0])" }; $t = $t.Replace($c[0], $c[1]) }
  [IO.File]::WriteAllText("$work-install.ps1", $t); (cmd /c "$clean -Command ""Get-Content -Raw '$work-install.ps1' | Invoke-Expression"" 2>&1") -join "`n"
}
try {
  $said = Come ''; $said; Must ($said.Contains('no signed version yet')) 'Before there is a signed version it does nothing'
  $said = Come 'Somebody Else'; $said; Must ($said.Contains('was not signed by us') -and -not (Test-Path $app)) 'A copy with another signature is thrown away'
  $said = Come 'Knowledge Base Proof'; $said; Must ((Test-Path $app) -and $said.Contains('is installed')) 'Ours is installed'; Start-Sleep 5; Must (@(Get-Process 'Knowledge Base' -ErrorAction SilentlyContinue).Count -gt 0) 'It opens'; Must (Test-Path "$data\chats\a.json") 'The chats from before are still there'
} finally { Stop-Process -Id $server.Id -Force }
Close-App
$said = Leave "yes`r`nremove`r`n"; $said; Must (-not (Test-Path $data) -and $said.Contains('Recycle Bin')) 'The whole word puts what it kept in the Recycle Bin'
foreach ($d in $decoys) { Must ([IO.File]::ReadAllText($d) -eq 'keep') "Untouched: $d" }
