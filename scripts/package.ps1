param(
    [ValidateSet('Debug', 'Release')]
    [string] $Configuration = 'Release'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$profileName = $Configuration.ToLowerInvariant()
$output = Join-Path $root "target/impulse-social-windows-$profileName.zip"
$files = [ordered]@{
    'impulse-social.exe' = "target/$profileName/impulse-social.exe"
    'LICENSE' = 'LICENSE'
    'README.md' = 'README.md'
    'CONTRIBUTING.md' = 'CONTRIBUTING.md'
    'assets/OFL.txt' = 'assets/OFL.txt'
    'docs/user-guide.md' = 'docs/user-guide.md'
    'docs/home.png' = 'docs/home.png'
    'docs/threads.png' = 'docs/threads.png'
    'docs/threads-advanced.png' = 'docs/threads-advanced.png'
    'docs/facebook.png' = 'docs/facebook.png'
    'docs/facebook-advanced.png' = 'docs/facebook-advanced.png'
    'docs/android-home.png' = 'docs/android-home.png'
    'docs/android-filters.png' = 'docs/android-filters.png'
    '.github/assets/mark.png' = '.github/assets/mark.png'
    '.github/assets/impulse-preview.webp' = '.github/assets/impulse-preview.webp'
    '.github/assets/social-preview.png' = '.github/assets/social-preview.png'
    '.github/assets/spaces.png' = '.github/assets/spaces.png'
    '.github/assets/filters.png' = '.github/assets/filters.png'
    '.github/assets/trailer-poster.webp' = '.github/assets/trailer-poster.webp'
    'promo/README.md' = 'promo/README.md'
}
foreach ($path in $files.Values) {
    if (!(Test-Path -LiteralPath (Join-Path $root $path) -PathType Leaf)) {
        throw "Missing $path. Build the $Configuration executable and check the source tree."
    }
}

$temp = "$output.$([Guid]::NewGuid()).tmp"
try {
    $zip = [System.IO.Compression.ZipFile]::Open($temp, 'Create')
    try {
        foreach ($entry in $files.GetEnumerator()) {
            $source = Join-Path $root $entry.Value
            if ($entry.Key.EndsWith('.md')) {
                # Link to the videos online and keep the illustrated guides available offline.
                $markdown = [System.IO.File]::ReadAllText($source)
                $assetPattern = '(?<=[("])(?:\.\.?/)?\.github/assets/([\w.-]+\.mp4)'
                $markdown = $markdown -replace $assetPattern, 'https://github.com/ahnafnafee/impulse-social/blob/main/.github/assets/$1'
                $writer = [System.IO.StreamWriter]::new($zip.CreateEntry($entry.Key).Open())
                try {
                    $writer.Write($markdown)
                } finally {
                    $writer.Dispose()
                }
                continue
            }
            [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $source, $entry.Key)
        }
    } finally {
        $zip.Dispose()
    }
    Move-Item -LiteralPath $temp -Destination $output -Force
    Write-Output $output
} finally {
    if (Test-Path -LiteralPath $temp) {
        Remove-Item -LiteralPath $temp
    }
}
