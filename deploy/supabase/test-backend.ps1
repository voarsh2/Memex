param(
  [string]$Namespace = "memex",
  [string]$Kubectl = "C:\Users\Admin\AppData\Roaming\Lens\binaries\kubectl\1.26\kubectl.exe",
  [string]$KubeConfig = "C:\Users\Admin\AppData\Roaming\Lens\kubeconfigs\988c864f-e141-4aae-8e75-d527708689f4-pasted-kubeconfig.yaml"
)

$ErrorActionPreference = "Stop"
$env:KUBECONFIG = $KubeConfig

if (!(Test-Path $Kubectl)) {
  throw "kubectl was not found at $Kubectl"
}
if (!(Get-Command npm -ErrorAction SilentlyContinue)) {
  throw "npm is required to run the backend tests."
}

$dbPod = & $Kubectl -n $Namespace get pods `
  -l cluster-name=memex-db,spilo-role=master `
  -o jsonpath='{.items[0].metadata.name}'
if ([string]::IsNullOrWhiteSpace($dbPod)) {
  throw "Could not find the current memex-db leader pod."
}

$secret = & $Kubectl -n $Namespace get secret postgres.memex-db.credentials.postgresql.acid.zalan.do `
  -o "jsonpath={.data.password}"
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($secret)) {
  throw "Could not read external-postgres password Secret."
}
$password = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($secret))
$encodedPassword = [Uri]::EscapeDataString($password)

$portForward = Start-Process -FilePath $Kubectl `
  -ArgumentList @("-n", $Namespace, "port-forward", "pod/$dbPod", "5433:5432") `
  -WindowStyle Hidden `
  -PassThru

try {
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    if ($portForward.HasExited) { break }
    if (Test-NetConnection -ComputerName 127.0.0.1 -Port 5433 -InformationLevel Quiet) {
      $ready = $true
      break
    }
    Start-Sleep -Seconds 1
  }
  if (!$ready) {
    throw "kubectl port-forward did not become ready."
  }

  $env:SUPABASE_DB_URL =
    "postgresql://postgres:$encodedPassword@127.0.0.1:5433/postgres?sslmode=disable"
  npm run test:backend
  if ($LASTEXITCODE -ne 0) {
    throw "Backend tests failed with exit code $LASTEXITCODE"
  }
}
finally {
  if ($portForward -and !$portForward.HasExited) {
    Stop-Process -Id $portForward.Id -Force -ErrorAction SilentlyContinue
  }
  Remove-Item Env:SUPABASE_DB_URL -ErrorAction SilentlyContinue
}
