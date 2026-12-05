# Clone models.dev and handle Windows-incompatible filenames
$repoUrl = "https://github.com/anomalyco/models.dev.git"
$targetDir = "D:\Plume Code\models.dev-fresh"

# Clone without checkout
Write-Output "Cloning repository..."
& git clone --no-checkout $repoUrl $targetDir 2>&1

# Enter the directory
Set-Location $targetDir

# Configure git to handle Windows filenames
& git config core.protectNTFS false

# Get list of all files
Write-Output "Getting file list..."
$files = & git ls-tree -r --name-only HEAD 2>&1

# Filter out files with : in the name
$cleanFiles = $files | Where-Object { $_ -notmatch ':' }

# Write clean file list to a temp file
$cleanFiles | Out-File -FilePath "clean-files.txt" -Encoding UTF8

Write-Output "Total files: $($files.Count)"
Write-Output "Clean files: $($cleanFiles.Count)"
Write-Output "Skipped files with ':': $(($files | Where-Object { $_ -match ':' }).Count)"

# Checkout only clean files
Write-Output "`nChecking out clean files..."
& git checkout HEAD -- $cleanFiles 2>&1

Write-Output "`nDone! Check $targetDir"
