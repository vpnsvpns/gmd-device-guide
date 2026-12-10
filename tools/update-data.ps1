# Скачивает все листы публичной Google-таблицы и сохраняет их в data/sheets.js
# Запуск:  powershell -ExecutionPolicy Bypass -File tools\update-data.ps1
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.Web
Add-Type -AssemblyName System.IO.Compression.FileSystem

$SheetId = '1eRew9GtZz_gpvAuEocC12j8iXREsZ4kCTB9Gz69xFm4'
$Sheets = [ordered]@{
    menu      = '277518691'
    keyboards = '1270436232'
    switches  = '1048614127'
    monitors  = '1088248121'
    mouse     = '273261908'
    os        = '42921253'
}

$SheetIdEn = '1KcFrx61sztRZNOoZAXz96EggUBBGZgjDDww-ZnIx7jw'
$SheetsEn = [ordered]@{
    menu      = '1220377562'
    keyboards = '1927623267'
    switches  = '1191088382'
    monitors  = '759074310'
    mouse     = '1330030079'
    os        = '712563545'
}

function Get-CleanText([string]$html) {
    $s = $html -replace '(?i)<br\s*/?>', "`n"
    $s = $s -replace '<[^>]+>', ''
    $s = [System.Web.HttpUtility]::HtmlDecode($s)
    $s = $s -replace "`t", ' '
    return $s.Trim()
}

function Get-RealUrl([string]$href) {
    $h = [System.Web.HttpUtility]::HtmlDecode($href)
    if ($h -match '^https://www\.google\.com/url\?q=(.*?)&sa=') {
        return [System.Uri]::UnescapeDataString($Matches[1])
    }
    return $h
}

function Convert-SheetHtml([string]$html) {
    $strikeCls = @{}
    foreach ($m in [regex]::Matches($html, '\.(s\d+)\{[^}]*line-through[^}]*\}')) {
        $strikeCls[$m.Groups[1].Value] = $true
    }
    $tbody = [regex]::Match($html, '(?s)<tbody>(.*?)</tbody>').Groups[1].Value
    $rows = [regex]::Matches($tbody, '(?s)<tr[^>]*>(.*?)</tr>')
    $occupied = @{}   # "r,c" -> $true (для rowspan)
    $result = New-Object System.Collections.ArrayList
    $r = 0
    foreach ($row in $rows) {
        $c = 0
        $cells = New-Object System.Collections.ArrayList
        foreach ($td in [regex]::Matches($row.Groups[1].Value, '(?s)<td([^>]*)>(.*?)</td>')) {
            while ($occupied.ContainsKey("$r,$c")) { $c++ }
            $attrs = $td.Groups[1].Value
            $inner = $td.Groups[2].Value
            $cs = 1; $rs = 1
            if ($attrs -match 'colspan="(\d+)"') { $cs = [int]$Matches[1] }
            if ($attrs -match 'rowspan="(\d+)"') { $rs = [int]$Matches[1] }
            for ($i = 1; $i -lt $rs; $i++) { for ($j = 0; $j -lt $cs; $j++) { $occupied["$($r + $i),$($c + $j)"] = $true } }
            $text = Get-CleanText $inner
            $links = @()
            foreach ($a in [regex]::Matches($inner, '(?s)<a [^>]*href="([^"]+)"[^>]*>(.*?)</a>')) {
                $links += , @((Get-CleanText $a.Groups[2].Value), (Get-RealUrl $a.Groups[1].Value))
            }
            if ($text.Length -gt 0 -or $links.Count -gt 0) {
                $cell = [ordered]@{ c = $c; t = $text }
                if ($rs -gt 1) { $cell.rs = $rs }
                if ($attrs -match 'class="([^"]+)"' -and $strikeCls.ContainsKey($Matches[1])) { $cell.st = 1 }
                if ($links.Count -gt 0) { $cell.l = $links }
                [void]$cells.Add($cell)
            }
            $c += $cs
        }
        [void]$result.Add($cells.ToArray())
        $r++
    }
    return , $result.ToArray()
}

function Convert-ColToIdx([string]$col) {
    $n = 0
    foreach ($ch in $col.ToUpper().ToCharArray()) { $n = $n * 26 + ([int]$ch - 64) }
    return ($n - 1)
}

function Get-XlsxComments([string]$sid, $tabNames) {
    $res = @{}
    $tmp = [System.IO.Path]::GetTempFileName()
    try {
        Invoke-WebRequest -UseBasicParsing "https://docs.google.com/spreadsheets/d/$sid/export?format=xlsx" -OutFile $tmp -TimeoutSec 40
        $zip = [System.IO.Compression.ZipFile]::OpenRead($tmp)
        function Read-ZipEntry([string]$p) {
            $e = $zip.GetEntry($p); if (!$e) { return '' }
            $sr = New-Object System.IO.StreamReader($e.Open())
            $t = $sr.ReadToEnd(); $sr.Close(); return $t
        }
        $sst = @()
        $sstTxt = Read-ZipEntry 'xl/sharedStrings.xml'
        if ($sstTxt) {
            [xml]$sstXml = $sstTxt
            $sst = @($sstXml.sst.si | ForEach-Object { ($_.SelectNodes(".//*[local-name()='t']") | ForEach-Object { $_.InnerText }) -join '' })
        }
        [xml]$wb = Read-ZipEntry 'xl/workbook.xml'
        [xml]$rels = Read-ZipEntry 'xl/_rels/workbook.xml.rels'
        $relMap = @{}
        foreach ($r in $rels.Relationships.Relationship) { $relMap[$r.Id] = $r.Target }
        foreach ($s in $wb.workbook.sheets.sheet) {
            $key = $tabNames[$s.name.Trim()]
            if (!$key) { continue }
            $rid = $s.GetAttribute('id', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships')
            $target = ($relMap[$rid] -replace '^/', ''); if (!$target) { continue }
            $shPath = if ($target -match '^xl/') { $target } else { "xl/$target" }
            $sFile = Split-Path $target -Leaf
            $sRelsTxt = Read-ZipEntry "xl/worksheets/_rels/$sFile.rels"
            $shTxt = Read-ZipEntry $shPath
            if (!$sRelsTxt -or !$shTxt) { continue }
            [xml]$sRels = $sRelsTxt
            $cr = $sRels.Relationships.Relationship | Where-Object { $_.Type -match 'comments$' } | Select-Object -First 1
            if (!$cr) { continue }
            $cp = ($cr.Target -replace '^\.\./', 'xl/').TrimStart('/')
            $cTxt = Read-ZipEntry $cp
            if (!$cTxt) { continue }
            [xml]$shXml = $shTxt
            $rowVals = @{}
            foreach ($rw in $shXml.worksheet.sheetData.row) {
                $rn = [int]$rw.r
                $rm = @{}
                foreach ($ce in $rw.c) {
                    if ($ce.r -match '^([A-Z]+)\d+$' -and $null -ne $ce.v) {
                        $ci = Convert-ColToIdx $Matches[1]
                        $val = if ($ce.t -eq 's') { $sst[[int]$ce.v] } else { [string]$ce.v }
                        $rm[$ci] = ($val -replace '\s+', ' ').Trim()
                    }
                }
                if ($rm.Count -gt 0) { $rowVals[$rn] = $rm }
            }
            [xml]$cXml = $cTxt
            $byKey = @{}; $byCell = @{}
            foreach ($cm in $cXml.comments.commentList.comment) {
                if ($cm.ref -match '^([A-Z]+)(\d+)$') {
                    $col = Convert-ColToIdx $Matches[1]
                    $rn = [int]$Matches[2]
                    $txt = (($cm.SelectNodes(".//*[local-name()='t']") | ForEach-Object { $_.InnerText }) -join '').Trim()
                    if (!$txt) { continue }
                    $rm = $rowVals[$rn]
                    $k0 = if ($rm -and $rm.ContainsKey(0)) { $rm[0] } else { '' }
                    $k1 = if ($rm -and $rm.ContainsKey(1)) { $rm[1] } else { '' }
                    if ($k0 -or $k1) { $byKey["$k0|$k1|$col"] = $txt }
                    elseif ($rm -and $rm.ContainsKey($col)) { $byCell["$col|$($rm[$col])"] = $txt }
                }
            }
            if ($byKey.Count -gt 0 -or $byCell.Count -gt 0) { $res[$key] = @{ byKey = $byKey; byCell = $byCell } }
        }
        $zip.Dispose()
    } catch {
        Write-Host "Предупреждение: не удалось загрузить комментарии из XLSX ($sid): $_"
    } finally {
        Remove-Item $tmp -Force -ErrorAction SilentlyContinue
    }
    return $res
}

function Export-SheetBundle([string]$sid, $map, $tabNames, [string]$fileName, [string]$varName, [bool]$withUpdated) {
    $commentsByTab = Get-XlsxComments $sid $tabNames
    $out = [ordered]@{}
    foreach ($key in $map.Keys) {
        $gid = $map[$key]
        Write-Host "Загрузка $fileName -> $key ($gid)..."
        $resp = Invoke-WebRequest -UseBasicParsing "https://docs.google.com/spreadsheets/d/$sid/htmlview/sheet?headers=false&gid=$gid"
        $html = [System.Text.Encoding]::UTF8.GetString($resp.RawContentStream.ToArray())
        $rows = Convert-SheetHtml $html
        $cdata = $commentsByTab[$key]
        if ($cdata) {
            foreach ($row in $rows) {
                $rm = @{}
                foreach ($c in $row) { $rm[$c.c] = ($c.t -replace '\s+', ' ').Trim() }
                $k0 = if ($rm.ContainsKey(0)) { $rm[0] } else { '' }
                $k1 = if ($rm.ContainsKey(1)) { $rm[1] } else { '' }
                foreach ($cell in $row) {
                    $cm = $cdata.byKey["$k0|$k1|$($cell.c)"]
                    if (!$cm -and $rm.ContainsKey($cell.c)) { $cm = $cdata.byCell["$($cell.c)|$($rm[$cell.c])"] }
                    if ($cm) { $cell.cm = $cm }
                }
            }
        }
        $out[$key] = $rows
    }
    $json = $out | ConvertTo-Json -Depth 10 -Compress
    $stamp = (Get-Date).ToString('yyyy-MM-dd HH:mm')
    $js = "// Сгенерировано tools/update-data.ps1 — не редактировать вручную`nwindow.$varName = $json;`n"
    if ($withUpdated) { $js += "window.SHEET_UPDATED = '$stamp';`n" }
    $dest = Join-Path $PSScriptRoot "..\data\$fileName"
    New-Item -ItemType Directory -Force (Split-Path $dest) | Out-Null
    [System.IO.File]::WriteAllText((Resolve-Path (Split-Path $dest)).Path + "\$fileName", $js, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "Готово: data/$fileName ($([math]::Round($js.Length / 1kb)) KB)"
}

$RuTabNames = @{ 'Быстрое меню' = 'menu'; 'Performance Keyboard Tierlist' = 'keyboards'; 'Magnetic switches' = 'switches'; 'Monitors' = 'monitors'; 'Mouse' = 'mouse'; 'CustomOS' = 'os' }
$EnTabNames = @{ 'Quick Menu' = 'menu'; 'Performance Keyboard Tierlist' = 'keyboards'; 'Magnetic switches' = 'switches'; 'Monitors' = 'monitors'; 'Mouse' = 'mouse'; 'CustomOS' = 'os' }

Export-SheetBundle $SheetId $Sheets $RuTabNames 'sheets.js' 'SHEET_DATA' $true
Export-SheetBundle $SheetIdEn $SheetsEn $EnTabNames 'sheets-en.js' 'SHEET_DATA_EN' $false
