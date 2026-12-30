$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$vendor = Join-Path $root 'vendor'
$viteConfigPath = Join-Path $root 'vite.aliases.ts'
$tsconfigPath = Join-Path $root 'tsconfig.json'

$canonical = @(
    'worldbrain-memex-common',
    'worldbrain-memex-stemmer',
    'worldbrain-storex',
    'worldbrain-storex-backend-dexie',
    'worldbrain-storex-middleware-change-watcher',
    'worldbrain-storex-pattern-modules',
    'worldbrain-storex-sync',
    'remove-stopwords',
    'page-metadata-parser'
)

function Assert-TargetExists([string] $target, [string] $source) {
    $relative = $target.Replace('*', '').Replace('/', [IO.Path]::DirectorySeparatorChar)
    $path = Join-Path $root $relative
    if (-not (Test-Path -LiteralPath $path)) {
        throw "$source references missing target: $target"
    }
}

foreach ($name in $canonical) {
    $path = Join-Path $vendor $name
    if (-not (Test-Path -LiteralPath $path -PathType Container)) {
        throw "Missing canonical vendor package: $path"
    }
    $manifest = Join-Path $path 'package.json'
    if (-not (Test-Path -LiteralPath $manifest -PathType Leaf)) {
        throw "Missing package manifest: $manifest"
    }
}

$duplicateDirectories = @(
    Get-ChildItem -LiteralPath $vendor -Directory |
        Where-Object {
            $_.Name -in @(
                'storex',
                'storex-backend-dexie',
                'storex-pattern-modules'
            ) -or $_.Name -match '^worldbrain-storex-.+-[0-9]'
        }
)
if ($duplicateDirectories.Count -gt 0) {
    $names = ($duplicateDirectories | Select-Object -ExpandProperty Name) -join ', '
    throw "Duplicate/non-canonical Storex vendor directories are not allowed: $names"
}

$expectedPackageVersions = @{
    'worldbrain-storex' = @{ name = '@worldbrain/storex'; version = '0.4.1' }
    'worldbrain-storex-backend-dexie' = @{ name = '@worldbrain/storex-backend-dexie'; version = '0.3.1' }
    'worldbrain-storex-pattern-modules' = @{ name = '@worldbrain/storex-pattern-modules'; version = '0.4.0' }
    'worldbrain-storex-sync' = @{ name = '@worldbrain/storex-sync'; version = '0.1.1' }
    'worldbrain-storex-middleware-change-watcher' = @{ name = '@worldbrain/storex-middleware-change-watcher'; version = '0.1.1' }
}
foreach ($entry in $expectedPackageVersions.GetEnumerator()) {
    $manifestPath = Join-Path (Join-Path $vendor $entry.Key) 'package.json'
    $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    if ($manifest.name -ne $entry.Value.name -or $manifest.version -ne $entry.Value.version) {
        throw "Canonical vendor identity mismatch in ${manifestPath}: expected $($entry.Value.name)@$($entry.Value.version)"
    }
}

$tsconfig = Get-Content -LiteralPath $tsconfigPath -Raw | ConvertFrom-Json
$tsPaths = @{}
foreach ($property in $tsconfig.compilerOptions.paths.PSObject.Properties) {
    $targets = @($property.Value)
    $tsPaths[$property.Name] = $targets
    foreach ($target in $targets) {
        Assert-TargetExists $target "tsconfig path '$($property.Name)'"
    }
}

$requiredTsPaths = @{
    '@worldbrain/storex' = 'vendor/worldbrain-storex/ts/index.ts'
    '@worldbrain/storex/ts' = 'vendor/worldbrain-storex/ts'
    '@worldbrain/storex/ts/*' = 'vendor/worldbrain-storex/ts/*'
    '@worldbrain/storex/lib' = 'vendor/worldbrain-storex/ts'
    '@worldbrain/storex/lib/*' = 'vendor/worldbrain-storex/ts/*'
    '@worldbrain/storex-backend-dexie' = 'vendor/worldbrain-storex-backend-dexie/ts/index.ts'
    '@worldbrain/storex-backend-dexie/ts' = 'vendor/worldbrain-storex-backend-dexie/ts'
    '@worldbrain/storex-backend-dexie/ts/*' = 'vendor/worldbrain-storex-backend-dexie/ts/*'
    '@worldbrain/storex-backend-dexie/lib' = 'vendor/worldbrain-storex-backend-dexie/ts'
    '@worldbrain/storex-backend-dexie/lib/*' = 'vendor/worldbrain-storex-backend-dexie/ts/*'
    '@worldbrain/storex-pattern-modules' = 'vendor/worldbrain-storex-pattern-modules/ts/index.ts'
    '@worldbrain/storex-pattern-modules/ts' = 'vendor/worldbrain-storex-pattern-modules/ts'
    '@worldbrain/storex-pattern-modules/ts/*' = 'vendor/worldbrain-storex-pattern-modules/ts/*'
    '@worldbrain/storex-pattern-modules/lib' = 'vendor/worldbrain-storex-pattern-modules/ts'
    '@worldbrain/storex-pattern-modules/lib/*' = 'vendor/worldbrain-storex-pattern-modules/ts/*'
    '@worldbrain/storex-sync' = 'vendor/worldbrain-storex-sync/ts/index.ts'
    '@worldbrain/storex-sync/ts' = 'vendor/worldbrain-storex-sync/ts'
    '@worldbrain/storex-sync/ts/*' = 'vendor/worldbrain-storex-sync/ts/*'
    '@worldbrain/storex-sync/lib' = 'vendor/worldbrain-storex-sync/ts'
    '@worldbrain/storex-sync/lib/*' = 'vendor/worldbrain-storex-sync/ts/*'
    '@worldbrain/storex-middleware-change-watcher' = 'vendor/worldbrain-storex-middleware-change-watcher/ts/index.ts'
    '@worldbrain/storex-middleware-change-watcher/ts' = 'vendor/worldbrain-storex-middleware-change-watcher/ts'
    '@worldbrain/storex-middleware-change-watcher/ts/*' = 'vendor/worldbrain-storex-middleware-change-watcher/ts/*'
    '@worldbrain/storex-middleware-change-watcher/lib' = 'vendor/worldbrain-storex-middleware-change-watcher/ts'
    '@worldbrain/storex-middleware-change-watcher/lib/*' = 'vendor/worldbrain-storex-middleware-change-watcher/ts/*'
}

foreach ($mapping in $requiredTsPaths.GetEnumerator()) {
    if (-not $tsPaths.ContainsKey($mapping.Key)) {
        throw "Missing required tsconfig path alias: $($mapping.Key)"
    }
    $actual = @($tsPaths[$mapping.Key])
    if (($actual.Count -ne 1) -or ($actual[0] -ne $mapping.Value)) {
        throw "tsconfig path alias does not resolve canonically: $($mapping.Key)"
    }
}

$viteText = Get-Content -LiteralPath $viteConfigPath -Raw
$viteVendorMatches = [regex]::Matches($viteText, 'vendor/[^''"\s,)]+')
$viteTargets = @($viteVendorMatches | ForEach-Object { $_.Value } | Sort-Object -Unique)
foreach ($target in $viteTargets) {
    $packageName = ($target -replace '^vendor/', '') -replace '/.*$', ''
    if ($canonical -notcontains $packageName) {
        throw "Vite aliases reference non-canonical vendor directory: $packageName"
    }
    Assert-TargetExists $target 'vite.config.ts'
}

$requiredViteMappings = @{
    '@worldbrain/storex$' = 'vendor/worldbrain-storex/ts/index.ts'
    '@worldbrain/storex/ts' = 'vendor/worldbrain-storex/ts'
    '@worldbrain/storex/lib' = 'vendor/worldbrain-storex/ts'
    '@worldbrain/storex-backend-dexie$' = 'vendor/worldbrain-storex-backend-dexie/ts/index.ts'
    '@worldbrain/storex-backend-dexie/ts' = 'vendor/worldbrain-storex-backend-dexie/ts'
    '@worldbrain/storex-backend-dexie/lib' = 'vendor/worldbrain-storex-backend-dexie/ts'
    '@worldbrain/storex-pattern-modules$' = 'vendor/worldbrain-storex-pattern-modules/ts/index.ts'
    '@worldbrain/storex-pattern-modules/ts' = 'vendor/worldbrain-storex-pattern-modules/ts'
    '@worldbrain/storex-pattern-modules/lib' = 'vendor/worldbrain-storex-pattern-modules/ts'
    '@worldbrain/storex-sync$' = 'vendor/worldbrain-storex-sync/ts/index.ts'
    '@worldbrain/storex-sync/ts' = 'vendor/worldbrain-storex-sync/ts'
    '@worldbrain/storex-sync/lib' = 'vendor/worldbrain-storex-sync/ts'
    '@worldbrain/storex-middleware-change-watcher$' = 'vendor/worldbrain-storex-middleware-change-watcher/ts/index.ts'
    '@worldbrain/storex-middleware-change-watcher/ts' = 'vendor/worldbrain-storex-middleware-change-watcher/ts'
    '@worldbrain/storex-middleware-change-watcher/lib' = 'vendor/worldbrain-storex-middleware-change-watcher/ts'
}

foreach ($mapping in $requiredViteMappings.GetEnumerator()) {
    $marker = "'$($mapping.Key)'"
    $start = $viteText.IndexOf($marker, [StringComparison]::Ordinal)
    if ($start -lt 0) {
        throw "Missing required Vite alias: $($mapping.Key)"
    }
    $snippetLength = [Math]::Min(500, $viteText.Length - $start)
    $snippet = $viteText.Substring($start, $snippetLength)
    if (-not $snippet.Contains("./$($mapping.Value)")) {
        throw "Vite alias does not resolve canonically: $($mapping.Key)"
    }
}

Write-Output "Vendor verification passed: $($canonical.Count) canonical packages and Storex alias mappings."
