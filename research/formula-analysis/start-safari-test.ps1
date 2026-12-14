$ErrorActionPreference = 'Stop'
$profiles = @(Get-NetConnectionProfile | Where-Object NetworkCategory -eq 'Private')
$interfaces = @(foreach ($profile in $profiles) {
    Get-NetIPAddress -InterfaceIndex $profile.InterfaceIndex -AddressFamily IPv4 |
        Where-Object { $_.IPAddress -match '^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)' -and $_.AddressState -eq 'Preferred' }
})
if ($interfaces.Count -eq 0) {
    throw 'No preferred IPv4 address was found on a Private network. Use a trusted home Wi-Fi and check its Windows network profile.'
}
for ($i = 0; $i -lt $interfaces.Count; $i++) {
    Write-Host ('[' + ($i + 1) + '] ' + $interfaces[$i].InterfaceAlias + ' ' + $interfaces[$i].IPAddress + '/' + $interfaces[$i].PrefixLength)
}
$choice = 0
if (-not [int]::TryParse((Read-Host 'Choose the trusted home Wi-Fi interface number'), [ref]$choice) -or
    $choice -lt 1 -or $choice -gt $interfaces.Count) { throw 'Invalid interface number.' }
$address = $interfaces[$choice - 1]
$network = $address.IPAddress + '/' + $address.PrefixLength
if ((Read-Host ('Share this fixed edition on ' + $network + ' for 45 minutes? Type START')) -cne 'START') { exit 0 }
$python = Get-Command python.exe -CommandType Application -ErrorAction Stop
& $python.Source (Join-Path $PSScriptRoot 'safari-server.py') --network $network --port 4186 --duration 45
exit $LASTEXITCODE
