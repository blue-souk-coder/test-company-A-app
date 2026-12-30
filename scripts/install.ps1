# Installs Knowledge Base on this computer, for you only. It downloads the newest signed version, checks who signed it, and refuses anything else.
# Everything is inside one function, so a download cut off halfway does nothing at all.
function Install-KnowledgeBase {
  $Publisher = ''  # The name on our signature. Empty until the first signed version, and until then nothing installs
  $Feed = 'https://api.github.com/repos/blue-souk-coder/test-company-A-app/releases?per_page=20'
  $From = 'https://github.com/blue-souk-coder/test-company-A-app/releases/download/'

  $ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
  function Stop-Here($why) { throw "$why Nothing was installed or changed." }
  $work = $null
  try {
    if (-not $Publisher) { Stop-Here 'There is no signed version yet, so there is nothing safe to install.' }
    if (-not [Environment]::Is64BitOperatingSystem -or [Environment]::OSVersion.Version.Major -lt 10) { Stop-Here 'Knowledge Base needs 64-bit Windows 10 or newer.' }
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    Write-Host 'Looking for the newest version'
    try { $all = Invoke-RestMethod -Uri $Feed -TimeoutSec 60 } catch { Stop-Here 'GitHub could not be reached. Check your connection, then try again.' }
    # The newest published version comes first. Drafts are never in this list
    $file = $all | Where-Object { -not $_.draft } | ForEach-Object { $_.assets } | Where-Object { $_.name -match '^Knowledge-Base-[\w.-]+-x64\.exe$' -and $_.browser_download_url.StartsWith($From) } | Select-Object -First 1
    if (-not $file) { Stop-Here 'No finished version was found for this computer.' }

    Write-Host "Downloading $($file.name)"
    $work = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid()))
    $setup = Join-Path $work $file.name
    try { Invoke-WebRequest -Uri $file.browser_download_url -OutFile $setup -UseBasicParsing } catch { Stop-Here 'The download did not finish. Try again.' }

    Write-Host 'Checking who made it'
    $sign = Get-AuthenticodeSignature -LiteralPath $setup
    $who = if ($sign.SignerCertificate) { $sign.SignerCertificate.GetNameInfo([Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false) } else { '' }
    if ($sign.Status -ne 'Valid' -or $who -cne $Publisher) { Stop-Here 'The download was not signed by us, so it was thrown away. Please tell whoever gave you this command.' }

    while (Get-Process -Name 'Knowledge Base' -ErrorAction SilentlyContinue) { Read-Host 'Knowledge Base is open. Close it, then press Enter here' | Out-Null }
    Write-Host 'Installing'
    $done = Start-Process -FilePath $setup -ArgumentList '/S' -Wait -PassThru
    if ($done.ExitCode) { Stop-Here 'The installer did not finish.' }
    $app = Join-Path $env:LOCALAPPDATA 'Programs\knowledge-base-app\Knowledge Base.exe'
    if (-not (Test-Path -LiteralPath $app)) { throw 'The installer finished, and the app is not where it should be. Please tell whoever gave you this command.' }
    Write-Host ''; Write-Host 'Knowledge Base is installed, and in the Start menu. Opening it now.'; Write-Host 'Your chats and settings are as they were, if you had it before.'
    Start-Process -FilePath $app
  } catch { Write-Host ''; Write-Host $_.Exception.Message -ForegroundColor Yellow; $global:LASTEXITCODE = 1 }
  finally { if ($work) { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue } }
}
Install-KnowledgeBase
