[CmdletBinding()]
param(
    [switch]$Release,
    [string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA\Android\Sdk" }),
    [string]$TargetDir = "$env:TEMP\impulse-target"
)

$ErrorActionPreference = 'Stop'
$bin = Join-Path $Sdk 'ndk\29.0.13599879\toolchains\llvm\prebuilt\windows-x86_64\bin'
$targets = [ordered]@{
    'x86_64-linux-android' = 'x86_64'
    'aarch64-linux-android' = 'arm64-v8a'
}
$profile = if ($Release) { 'release' } else { 'debug' }
$arguments = @('build', '--locked', '--lib', '--target-dir', $TargetDir, '-j', '6')
if ($Release) { $arguments += '--release' }

Push-Location (Join-Path $PSScriptRoot '..')
try {
    foreach ($target in $targets.Keys) {
        $linker = Join-Path $bin "${target}26-clang.cmd"
        if (!(Test-Path -LiteralPath $linker)) { throw "Missing NDK linker $linker" }
        $arguments += @('--target', $target, '--config', "target.$target.linker='$linker'")
    }
    & cargo @arguments
    if ($LASTEXITCODE -ne 0) { throw 'Rust Android build failed' }
    foreach ($target in $targets.Keys) {
        $dest = Join-Path 'android\app\src\main\jniLibs' $targets[$target]
        New-Item -ItemType Directory -Force -Path $dest | Out-Null
        $library = Join-Path $dest 'libimpulse_social.so'
        Copy-Item -LiteralPath "$TargetDir\$target\$profile\libimpulse_social.so" -Destination $library -Force
        & "$bin\llvm-strip.exe" --strip-unneeded $library
        if ($LASTEXITCODE -ne 0) { throw "Cannot strip $library" }
        Get-Item -LiteralPath $library
    }
} finally {
    Pop-Location
}
