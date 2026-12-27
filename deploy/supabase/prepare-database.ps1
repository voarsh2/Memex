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

$pod = & $Kubectl -n $Namespace get pods `
  -l cluster-name=memex-db,spilo-role=master `
  -o jsonpath='{.items[0].metadata.name}'

if ([string]::IsNullOrWhiteSpace($pod)) {
  throw "Could not find the current memex-db leader pod."
}

$sqlPath = Join-Path $PSScriptRoot "database-post-bootstrap.sql"
$secret = & $Kubectl -n $Namespace get secret external-postgres -o jsonpath="{.data.password}"
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($secret)) {
  throw "Could not read external-postgres password Secret."
}
$dbPassword = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($secret))
$escapedPassword = $dbPassword.Replace("'", "''")
$sql = (Get-Content $sqlPath -Raw) + @"

ALTER ROLE supabase_admin PASSWORD '$escapedPassword';
ALTER ROLE supabase_auth_admin PASSWORD '$escapedPassword';
ALTER ROLE supabase_storage_admin PASSWORD '$escapedPassword';
ALTER ROLE authenticator PASSWORD '$escapedPassword';
ALTER ROLE anon PASSWORD '$escapedPassword';
ALTER ROLE authenticated PASSWORD '$escapedPassword';
"@
$encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($sql))
$remote = "echo $encoded | base64 -d | psql -v ON_ERROR_STOP=1 -U postgres -d postgres -f -"

& $Kubectl -n $Namespace exec $pod -c postgres -- sh -lc $remote
if ($LASTEXITCODE -ne 0) {
  throw "Database post-bootstrap cleanup failed."
}

Write-Host "Applied idempotent Supabase role cleanup to leader pod $pod."

