param(
  [string]$Namespace = "memex",
  [string]$Kubectl = "C:\Users\Admin\AppData\Roaming\Lens\binaries\kubectl\1.26\kubectl.exe",
  [string]$KubeConfig = "C:\Users\Admin\AppData\Roaming\Lens\kubeconfigs\988c864f-e141-4aae-8e75-d527708689f4-pasted-kubeconfig.yaml"
)

$ErrorActionPreference = "Stop"
$env:KUBECONFIG = $KubeConfig

if (!(Get-Command npx -ErrorAction SilentlyContinue)) {
  throw "npx is required to apply the repository migrations."
}

$dbPod = & $Kubectl -n $Namespace get pods `
  -l cluster-name=memex-db,spilo-role=master `
  -o jsonpath='{.items[0].metadata.name}'
if ([string]::IsNullOrWhiteSpace($dbPod)) {
  throw "Could not find the current memex-db leader pod."
}

$stdout = Join-Path $env:TEMP "memex-db-port-forward-$PID.out.log"
$stderr = Join-Path $env:TEMP "memex-db-port-forward-$PID.err.log"
$portForward = Start-Process -FilePath $Kubectl `
  -ArgumentList @("-n", $Namespace, "port-forward", "pod/$dbPod", "5433:5432") `
  -WindowStyle Hidden `
  -RedirectStandardOutput $stdout `
  -RedirectStandardError $stderr `
  -PassThru

try {
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    if ($portForward.HasExited) { break }
    $probe = Test-NetConnection -ComputerName 127.0.0.1 -Port 5433 -InformationLevel Quiet
    if ($probe) {
      $ready = $true
      break
    }
    Start-Sleep -Seconds 1
  }
  if (!$ready) {
    $details = @()
    if (Test-Path $stdout) { $details += Get-Content $stdout -Raw }
    if (Test-Path $stderr) { $details += Get-Content $stderr -Raw }
    throw "kubectl port-forward did not become ready.`n$($details -join "`n")"
  }
  $secret = & $Kubectl -n $Namespace get secret postgres.memex-db.credentials.postgresql.acid.zalan.do `
    -o "jsonpath={.data.password}"
  if ([string]::IsNullOrWhiteSpace($secret)) {
    throw "Could not read the Zalando postgres password."
  }

  $password = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($secret))
  $encodedPassword = [Uri]::EscapeDataString($password)
  $dbUrl = "postgresql://postgres:$encodedPassword@127.0.0.1:5433/postgres?sslmode=disable"

  $env:SUPABASE_DB_URL = $dbUrl
  npx supabase db push --yes "--remote=$dbUrl"
  if ($LASTEXITCODE -ne 0) {
    throw "supabase db push failed with exit code $LASTEXITCODE"
  }
}
finally {
  if ($portForward -and !$portForward.HasExited) {
    Stop-Process -Id $portForward.Id -Force -ErrorAction SilentlyContinue
  }
  Remove-Item $stdout, $stderr -Force -ErrorAction SilentlyContinue
  Remove-Item Env:SUPABASE_DB_URL -ErrorAction SilentlyContinue
}

