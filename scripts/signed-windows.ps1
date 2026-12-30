# Looks at the finished Windows installer the way a stranger's computer would, before anybody can download it.
param([Parameter(Mandatory)][string]$Publisher)
$ErrorActionPreference = 'Stop'
if (-not (Select-String -LiteralPath scripts/install.ps1 -SimpleMatch "`$Publisher = '$($Publisher.Replace("'", "''"))'" -Quiet)) { throw 'scripts/install.ps1 names another publisher, so its command would refuse this version. Put the name there first.' }
foreach ($file in @(Get-ChildItem dist/*.exe) + @(Get-Item 'dist/win-unpacked/Knowledge Base.exe')) {
  $sign = Get-AuthenticodeSignature -LiteralPath $file.FullName
  $who = if ($sign.SignerCertificate) { $sign.SignerCertificate.GetNameInfo('SimpleName', $false) } else { 'nobody' }
  if ($sign.Status -ne 'Valid' -or $who -cne $Publisher) { throw "$($file.Name) is signed by $who, and Windows says $($sign.Status)" }
  if (-not $sign.TimeStamperCertificate) { throw "$($file.Name) has no time on its signature, so it would stop working within days" }
  "yes  $($file.Name)"
}
