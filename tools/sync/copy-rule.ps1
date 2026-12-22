# Decides what to do with a register that exists on the server and on this PC, from the "last saved" times.
#  copy = the server file is newer (or there is no local file); keep = the PC file is newer; same = no copy needed.
function Get-CopyAction($server, $local) {
  if ($null -eq $local) { return 'copy' }
  $diff = ($server - $local).TotalSeconds
  if ([math]::Abs($diff) -le 2) { return 'same' }
  if ($diff -gt 0) { return 'copy' }
  return 'keep'
}
