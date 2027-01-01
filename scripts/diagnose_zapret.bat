@echo off
net session >nul 2>&1
if %errorlevel% neq 0 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = (Get-Content -Raw -Encoding UTF8 '%~f0') -split '(?m)^#__PS__\r?$'; Invoke-Expression $s[-1]"
exit /b
#__PS__
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$rep = New-Object System.Collections.Generic.List[string]
$issues = New-Object System.Collections.Generic.List[string]
$fixes = New-Object System.Collections.Generic.List[string]

function Out-Log($status, $txt) {
    $tag = switch ($status) {
        'OK'   { '[НОРМ]' }
        'WARN' { '[ВНИМАНИЕ]' }
        'FAIL' { '[НЕ НОРМ]' }
        default{ '[ИНФО]' }
    }
    $line = "$tag $txt"
    $rep.Add($line)
    $color = switch ($status) { 'OK' { 'Green' } 'WARN' { 'Yellow' } 'FAIL' { 'Red' } default { 'Cyan' } }
    Write-Host $line -ForegroundColor $color
}
function Add-Problem($p, $f) {
    if (-not $issues.Contains($p)) { $issues.Add($p) }
    if (-not $fixes.Contains($f)) { $fixes.Add($f) }
}

Write-Host "======================================================================" -ForegroundColor Magenta
Write-Host "   ENZLI BROWSER — ПОЛНАЯ ДИАГНОСТИКА И АВТОПОЧИНКА ZAPRET (v3)" -ForegroundColor Magenta
Write-Host "======================================================================" -ForegroundColor Magenta

# 1. Система, WebView2, часы, HVCI и антивирусы
Write-Host "`n--- 1. Система, ядро Windows, WebView2 и антивирусы ---" -ForegroundColor White
$os = Get-CimInstance Win32_OperatingSystem
Out-Log 'OK' "ОС: $($os.Caption) (Build $($os.BuildNumber)) (НОРМ)"

# Проверка WebView2 Runtime
$wvKeys = @(
    'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}',
    'HKCU:\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
)
$wvVer = $wvKeys | ForEach-Object { (Get-ItemProperty $_).pv } | Where-Object { $_ } | Select-Object -First 1
if ($wvVer) { Out-Log 'OK' "Microsoft Edge WebView2 Runtime: v$wvVer (НОРМ)" }
else {
    Out-Log 'FAIL' "Microsoft Edge WebView2 Runtime не найден (НЕ НОРМ)"
    Add-Problem "Отсутствует WebView2 Runtime — ядро Enzli Browser не сможет рендерить страницы." "Установите Evergreen WebView2 Runtime с сайта Microsoft."
}

# Проверка точности системных часов (важно для TLS и DoH)
try {
    $hdr = & curl.exe -sI --max-time 4 "http://neverssl.com" 2>$null | Where-Object { $_ -match '^Date:' } | Select-Object -First 1
    if ($hdr) {
        $srvTime = [DateTimeOffset]::Parse(($hdr -replace '^Date:\s*','').Trim()).UtcDateTime
        $diffSec = [Math]::Abs(([DateTime]::UtcNow - $srvTime).TotalSeconds)
        if ($diffSec -lt 120) { Out-Log 'OK' "Системные часы Windows точны (расхождение $([int]$diffSec) сек) (НОРМ)" }
        else {
            Out-Log 'FAIL' "Сбиты системные часы Windows! Разница $([int]$diffSec) сек (НЕ НОРМ)"
            Add-Problem "На ПК сбита дата/время — из-за этого рвутся TLS-сертификаты и DoH." "Включите автоматическую синхронизацию времени в Параметрах Windows."
        }
    }
} catch {}

# HVCI (Изоляция ядра)
$hvci = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity').Enabled
if ($hvci -eq 1) {
    Out-Log 'WARN' "Изоляция ядра / Целостность памяти (HVCI=1): ВКЛЮЧЕНА (может блокировать WinDivert)"
    Add-Problem "Включена «Целостность памяти» (HVCI) — блокирует старые драйверы WinDivert." "Безопасность Windows -> Безопасность устройства -> Изоляция ядра -> выключите «Целостность памяти»."
} else { Out-Log 'OK' "Изоляция ядра (HVCI): выключена (НОРМ)" }

# Антивирусы
$avs = @(Get-CimInstance -Namespace root\SecurityCenter2 -ClassName AntiVirusProduct | Select-Object -ExpandProperty displayName)
$thirdAv = @($avs | Where-Object { $_ -notmatch 'Windows Defender|Защитник Windows' })
if ($thirdAv.Count -gt 0) {
    Out-Log 'WARN' "Антивирусы: $($avs -join ', ') (сторонний АВ может резать WinDivert)"
    Add-Problem "Сторонний антивирус ($($thirdAv -join ', ')) часто блокирует пакеты WinDivert." "Добавьте %LOCALAPPDATA%\Enzli\zapret и winws2.exe/winws.exe в исключения антивируса."
} else { Out-Log 'OK' "Антивирус: стандартный Windows Defender (НОРМ)" }

# 2. Провайдер (ASN) и настройки Enzli Browser
Write-Host "`n--- 2. Провайдер (ASN) и настройки Enzli Browser ---" -ForegroundColor White
$ispName = "Не определён"
try {
    $ipJson = & curl.exe -s --max-time 4 "http://ip-api.com" 2>$null | ConvertFrom-Json
    if ($ipJson.status -eq 'success') {
        $ispName = "$($ipJson.isp) ($($ipJson.as), $($ipJson.country))"
        Out-Log 'OK' "Провайдер / ASN: $ispName (НОРМ)"
        $hint = switch -Regex ($ispName) {
            'Rostelecom|RTComm' { "Для Ростелекома лучше всего подходят general_alt.bat, general_alt2.bat или fake_tls_auto." }
            'MTS|Mobile TeleSystems' { "Для МТС часто лучше работают general_alt3.bat / split2 / multisplit пресеты." }
            'VimpelCom|Beeline' { "Для Билайна хорошо подходят general.bat, general_alt.bat или пресеты с fake+multisplit." }
            'MegaFon' { "Для МегаФона часто нужны пресеты с авто-TTL или general_alt4.bat." }
            'ER-Telecom|Dom\.ru' { "Для Дом.ру обычно отлично работает стандартный general.bat или general_alt.bat." }
            default { "Используйте встроенный Автоподбор в Enzli или пункт [3] в меню ниже." }
        }
        Out-Log 'INFO' "Совет по провайдеру: $hint"
    } else { Out-Log 'WARN' "Не удалось определить провайдера (нет ответа ip-api)" }
} catch { Out-Log 'WARN' "Не удалось определить провайдера" }

$cfgPaths = @(
    "$env:APPDATA\com.enzli.browser\settings.json",
    "$env:LOCALAPPDATA\com.enzli.browser\settings.json",
    "$env:APPDATA\Enzli Browser\settings.json",
    "$env:LOCALAPPDATA\Enzli Browser\settings.json"
)
$cfgFile = $cfgPaths | Where-Object { Test-Path $_ } | Select-Object -First 1
$cfg = @{}
if ($cfgFile) {
    Out-Log 'OK' "Файл настроек Enzli найден: $cfgFile (НОРМ)"
    $rawObj = Get-Content -Raw -Encoding UTF8 $cfgFile | ConvertFrom-Json
    foreach ($prop in $rawObj.PSObject.Properties) { $cfg[$prop.Name] = $prop.Value }
} else { Out-Log 'WARN' "Файл settings.json ещё не создан (используются дефолтные настройки)" }

$preset   = if ($cfg['enzli.zapret_preset']) { $cfg['enzli.zapret_preset'] } else { 'general.bat' }
$exclRu   = $cfg['enzli.zapret_exclude']
$dohOn    = $cfg['enzli.doh']
$dohUrl   = if ($cfg['enzli.doh_url']) { $cfg['enzli.doh_url'] } else { 'https://cloudflare-dns.com' }
$vlessOn  = $cfg['enzli.vless_on']
$proxyOn  = $cfg['enzli.proxy_on']

Out-Log 'INFO' "Выбранный пресет: $preset | Режим: $(if ($exclRu -eq '1') { 'Только браузер (TCP 80/443)' } else { 'Весь ПК (TCP + UDP/QUIC)' })"
if ($dohOn -eq '0') {
    Out-Log 'FAIL' "Шифрованный DNS (DoH) в браузере: ВЫКЛЮЧЕН (НЕ НОРМ)"
    Add-Problem "Отключён DoH в Enzli Browser — провайдер подменяет DNS-ответы для YouTube/Discord." "Настройки Enzli -> Приватность -> включите DoH (Cloudflare 1.1.1.1)."
} else { Out-Log 'OK' "Шифрованный DNS (DoH): ВКЛЮЧЁН ($dohUrl) (НОРМ)" }

if ($vlessOn -eq '1' -or $proxyOn -eq '1') {
    Out-Log 'FAIL' "Одновременно активен VLESS/прокси (vless_on=$vlessOn, proxy_on=$proxyOn) (НЕ НОРМ)"
    Add-Problem "Включён VLESS/прокси поверх Zapret — возможен конфликт маршрутизации." "Отключите VLESS/прокси при работе через Zapret."
} else { Out-Log 'OK' "Встроенный прокси/VLESS в Enzli: выключен, не мешает Zapret (НОРМ)" }
# 3. Целостность Zapret, Game Filter, IPSet и исключения Defender
Write-Host "`n--- 3. Файлы Zapret, Game Filter, IPSet и Defender ---" -ForegroundColor White
$zapBase = Join-Path $env:LOCALAPPDATA "Enzli\zapret"
if (-not (Test-Path $zapBase)) { $zapBase = "C:\EnzliZapret" }

$zapRoot = $null
if (Test-Path $zapBase) {
    $batAny = Get-ChildItem -Path $zapBase -Recurse -Depth 3 -Filter "general*.bat" | Select-Object -First 1
    if ($batAny) { $zapRoot = $batAny.DirectoryName }
    $verFile = Join-Path $zapBase "version.txt"
    $ver = if (Test-Path $verFile) { (Get-Content -Raw $verFile).Trim() } else { "неизвестна" }
    Out-Log 'INFO' "Папка Zapret: $zapBase (версия сборки: $ver)"
}

$mpPref = Get-MpPreference
$exclPaths = @($mpPref.ExclusionPath)
$hasExcl = ($exclPaths -contains $zapBase) -or ($zapRoot -and ($exclPaths -contains $zapRoot))
if ($hasExcl) { Out-Log 'OK' "Исключение Windows Defender для папки Zapret: ДОБАВЛЕНО (НОРМ)" }
else {
    Out-Log 'FAIL' "Исключение Windows Defender для папки Zapret: ОТСУТСТВУЕТ (НЕ НОРМ)"
    Add-Problem "Папка Zapret не в исключениях Windows Defender — Защитник может блокировать WinDivert64.sys." "Выберите пункт [1] в меню внизу скрипта, чтобы добавить исключение автоматически."
}

$allBats = @()
if (-not $zapRoot) {
    Out-Log 'FAIL' "Пресеты general*.bat не найдены в $zapBase (НЕ НОРМ)"
    Add-Problem "Zapret не установлен в Enzli Browser." "Откройте Enzli -> Расширения -> Zapret и нажмите «Скачать и установить Zapret»."
} else {
    $winws = Get-ChildItem -Path $zapRoot -Recurse -Filter "winws*.exe" | Select-Object -First 1
    $wdSys = Get-ChildItem -Path $zapRoot -Recurse -Filter "WinDivert*.sys" | Select-Object -First 1
    $wdDll = Get-ChildItem -Path $zapRoot -Recurse -Filter "WinDivert*.dll" | Select-Object -First 1
    $bins  = @(Get-ChildItem -Path $zapRoot -Recurse -Filter "*.bin")
    $lists = @(Get-ChildItem -Path $zapRoot -Recurse -Filter "*.txt")
    $allBats = @(Get-ChildItem -Path $zapRoot -Filter "general*.bat")

    if ($winws -and $wdSys -and $wdDll) { Out-Log 'OK' "Ядро и драйвер: $($winws.Name) + $($wdSys.Name) + $($wdDll.Name) (НОРМ)" }
    else { Out-Log 'FAIL' "Повреждены файлы ядра/драйвера (winws или WinDivert отсутствуют) (НЕ НОРМ)"; Add-Problem "Удалён winws или WinDivert." "Добавьте исключение [1] и переустановите Zapret в браузере." }

    if ($bins.Count -gt 0) { Out-Log 'OK' "Fake-пейлоады (.bin): $($bins.Count) файлов | Пресетов: $($allBats.Count) (НОРМ)" }
    else { Out-Log 'FAIL' "Отсутствуют .bin файлы fake-пакетов (НЕ НОРМ)"; Add-Problem "Неполная распаковка архива Zapret." "Нажмите «Обновить» в карточке Zapret." }

    # Проверка Game Filter и IPSet (Zapret 1.9+ / 2.0+)
    $gfFlag = Get-ChildItem -Path $zapRoot -Recurse -Filter "game_filter.enabled" | Select-Object -First 1
    if ($gfFlag) { Out-Log 'OK' "Game Filter (порты 1024-65535 для игр/голоса Discord): ВКЛЮЧЁН (НОРМ)" }
    else { Out-Log 'INFO' "Game Filter: стандартный режим (только веб/основные порты)" }

    $ipsetFile = Get-ChildItem -Path $zapRoot -Recurse -Filter "ipset-all.txt" | Select-Object -First 1
    if ($ipsetFile) {
        $ipLines = @(Get-Content $ipsetFile.FullName | Where-Object { $_.Trim() -ne '' })
        $ipMode = if ($ipLines.Count -eq 0) { "none (отключён — обход только по доменам)" } elseif ($ipLines -contains '0.0.0.0/32') { "none (заглушка 0.0.0.0/32)" } else { "loaded ($($ipLines.Count) подсетей)" }
        Out-Log 'OK' "Режим IPSet (ipset-all.txt): $ipMode (НОРМ)"
    }

    $activeBat = Join-Path $zapRoot $preset
    if (Test-Path $activeBat) {
        $batTxt = Get-Content -Raw $activeBat
        $filters = [regex]::Matches($batTxt, '--(?:wf|filter)-(?:tcp|udp|l3|l7)=[^\s"^]+') | ForEach-Object { $_.Value } | Select-Object -Unique
        Out-Log 'OK' "Активный пресет $preset валиден. Фильтры: $($filters -join ' ') (НОРМ)"
    } else {
        Out-Log 'FAIL' "Выбранный пресет '$preset' не найден в папке Zapret (НЕ НОРМ)"
        Add-Problem "Пресет '$preset' отсутствует." "Выберите существующий пресет в Enzli Browser или запустите автоподбор [3]."
    }
}

# 4. Службы, процессы, MTU, IPv6, hosts и конфликты
Write-Host "`n--- 4. Процессы, драйвер WinDivert, сеть (MTU/IPv6) и hosts ---" -ForegroundColor White
$bfe = Get-Service -Name 'BFE'
if ($bfe.Status -eq 'Running') { Out-Log 'OK' "Служба BFE (Base Filtering Engine): Running (НОРМ)" }
else { Out-Log 'FAIL' "Служба BFE остановлена (НЕ НОРМ)"; Add-Problem "Остановлена служба BFE." "Выполните: net start BFE" }

$procs = @(Get-Process -Name "winws","winws2")
if ($procs.Count -gt 0) {
    foreach ($p in $procs) {
        $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$($p.Id)").CommandLine
        Out-Log 'OK' "Процесс обхода DPI: $($p.Name).exe ЗАПУЩЕН (PID $($p.Id)) (НОРМ)"
        Out-Log 'INFO' "Параметры запуска: $cmd"
    }
} else {
    Out-Log 'FAIL' "Процесс winws.exe / winws2.exe: НЕ ЗАПУЩЕН (НЕ НОРМ)"
    Add-Problem "Zapret сейчас выключен (процесс winws/winws2 не активен)." "Включите тумблер Zapret в Enzli Browser и подтвердите запрос UAC."
}

$wdSvc = sc.exe query WinDivert 2>&1 | Out-String
if ($wdSvc -match 'RUNNING') { Out-Log 'OK' "Служба драйвера ядра WinDivert: RUNNING (НОРМ)" }
else { Out-Log 'WARN' "Служба драйвера WinDivert: не активна (запускается вместе с winws)" }

# Проверка MTU активного интернет-интерфейса
$defRoute = Get-NetRoute -DestinationPrefix "0.0.0.0/0" | Sort-Object RouteMetric | Select-Object -First 1
if ($defRoute) {
    $ifIdx = $defRoute.InterfaceIndex
    $ipIf = Get-NetIPInterface -InterfaceIndex $ifIdx -AddressFamily IPv4
    $mtu = $ipIf.NlMtu
    if ($mtu -ge 1400) { Out-Log 'OK' "Сетевой интерфейс '$($ipIf.InterfaceAlias)' | MTU: $mtu (НОРМ)" }
    else {
        Out-Log 'WARN' "Заниженный MTU=$mtu на '$($ipIf.InterfaceAlias)' (НЕ НОРМ — может резать fake-пакеты)"
        Add-Problem "Слишком низкий MTU ($mtu) на сетевом адаптере." "Проверьте настройки роутера/PPPoE или поднимите MTU до 1480-1500."
    }
}

# Проверка IPv6
$v6Dns = Resolve-DnsName "https://youtube.com" -Type AAAA -ErrorAction SilentlyContinue
if ($v6Dns) {
    Out-Log 'WARN' "Активен IPv6 (YouTube отдаёт IPv6 AAAA) — браузер может идти мимо IPv4-правил Zapret (НЕ НОРМ)"
    Add-Problem "Включён IPv6, через который трафик идёт в обход правил Zapret." "Отключите IPv6 в свойствах сетевого адаптера Windows или используйте пресет с поддержкой IPv6."
} else { Out-Log 'OK' "IPv6 утечек мимо правил Zapret: нет (НОРМ)" }

# Проверка конфликтующих процессов и TUN-адаптеров
$badProcs = @('goodbyedpi','ciadpi','byedpi','amnezia','wireguard','openvpn','v2rayn','nekoray','happ','clash','sing-box','hiddify','protonvpn','windscribe','outline')
$foundBad = @(Get-Process | Where-Object { $badProcs -contains $_.ProcessName.ToLower() })
if ($foundBad.Count -gt 0) {
    $bNames = ($foundBad | Select-Object -ExpandProperty ProcessName -Unique) -join ', '
    Out-Log 'FAIL' "Запущены конфликтующие VPN/DPI программы: $bNames (НЕ НОРМ)"
    Add-Problem "Конфликт со сторонним VPN/DPI ($bNames)." "Закройте $bNames или отключите там TUN / системный прокси."
} else { Out-Log 'OK' "Конфликтующие VPN/DPI процессы: отсутствуют (НОРМ)" }

$tunAdapters = @(Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and ($_.InterfaceDescription -match 'Wintun|WireGuard|TAP|OpenVPN|Clash|Sing|Amnezia|VPN|Radmin') })
if ($tunAdapters.Count -gt 0) {
    Out-Log 'WARN' "Активны виртуальные сетевые адаптеры: $(($tunAdapters | Select-Object -ExpandProperty Name) -join ', ')"
}

$hostsPath = "$env:SystemRoot\System32\drivers\etc\hosts"
$hostsBad = @(Get-Content $hostsPath | Where-Object { $_ -notmatch '^\s*#' -and $_ -match 'youtube|googlevideo|discord|ytimg' })
if ($hostsBad.Count -gt 0) {
    Out-Log 'FAIL' "В файле hosts найдены старые записи YouTube/Discord ($($hostsBad.Count) строк) (НЕ НОРМ)"
    Add-Problem "В системном файле hosts прописаны устаревшие IP." "Удалите строки с youtube/discord из $hostsPath."
} else { Out-Log 'OK' "Системный файл hosts: чист (НОРМ)" }

$inet = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings'
if ($inet.ProxyEnable -eq 1) {
    Out-Log 'FAIL' "Включён системный прокси Windows: $($inet.ProxyServer) (НЕ НОРМ)"
    Add-Problem "Включён системный прокси Windows ($($inet.ProxyServer))." "Отключите системный прокси в Параметрах Windows."
} else { Out-Log 'OK' "Системный прокси Windows: выключен (НОРМ)" }
# 5. Живые сетевые тесты
Write-Host "`n--- 5. Живые сетевые тесты (YouTube / Video CDN / Discord / DoH) ---" -ForegroundColor White
$dohEndpoint = "https://cloudflare-dns.com"
$tests = @(
    @{ Name = "Cloudflare DoH (1.1.1.1)"; Url = "https://1.1.1"; UseDoh = $false },
    @{ Name = "YouTube Главная (с DoH)"; Url = "https://youtube.com"; UseDoh = $true },
    @{ Name = "YouTube Видео CDN (googlevideo)"; Url = "https://googlevideo.com"; UseDoh = $true },
    @{ Name = "YouTube Превью (https://ytimg.com)"; Url = "https://ytimg.com"; UseDoh = $true },
    @{ Name = "Discord API (с DoH)"; Url = "https://discord.com"; UseDoh = $true },
    @{ Name = "Discord Gateway (WSS)"; Url = "https://discord.gg"; UseDoh = $true },
    @{ Name = "YouTube (обычный DNS провайдера)"; Url = "https://youtube.com"; UseDoh = $false }
)

$ytDohOk = $false; $ytSysOk = $false; $cdnOk = $false; $dcOk = $false
foreach ($t in $tests) {
    $a = @("-sI", "--max-time", "4")
    if ($t.UseDoh) { $a += @("--doh-url", $dohEndpoint) }
    $a += $t.Url
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $out = & curl.exe @a 2>&1
    $code = $LASTEXITCODE
    $sw.Stop()
    if ($code -eq 0 -and ($out -match 'HTTP/')) {
        $st = ($out | Where-Object { $_ -match '^HTTP/' } | Select-Object -First 1).Trim()
        Out-Log 'OK' "$($t.Name): ДОСТУПЕН ($st, $($sw.ElapsedMilliseconds) мс) (НОРМ)"
        if ($t.Name -match "YouTube Главная") { $ytDohOk = $true }
        if ($t.Name -match "обычный DNS")     { $ytSysOk = $true }
        if ($t.Name -match "googlevideo")     { $cdnOk = $true }
        if ($t.Name -match "Discord API")     { $dcOk = $true }
    } else {
        $reason = switch ($code) {
            6  { "ошибка DNS" }
            7  { "порт закрыт/отклонён" }
            28 { "таймаут / режется DPI" }
            35 { "сброс TLS Handshake (DPI)" }
            56 { "разрыв соединения" }
            default { "код curl=$code" }
        }
        Out-Log 'FAIL' "$($t.Name): НЕДОСТУПЕН ($reason) (НЕ НОРМ)"
    }
}

if ($ytDohOk -and -not $ytSysOk) { Add-Problem "Провайдер подменяет DNS (с DoH работает, без DoH — нет)." "Включите DoH в настройках Enzli Browser." }
if ($ytDohOk -and -not $cdnOk)   { Add-Problem "YouTube открывается, но видео-серверы (googlevideo) блокируются DPI." "Включите режим «Весь ПК» и запустите автоподбор пресета [3]." }
if (-not $ytDohOk -and $procs.Count -gt 0) { Add-Problem "Zapret запущен, но текущий пресет ($preset) не пробивает DPI провайдера." "Запустите автоподбор пресета [3] в меню ниже." }

# 6. Итоговый вердикт и копирование отчёта в буфер обмена
Write-Host "`n======================================================================" -ForegroundColor Magenta
Write-Host "   ИТОГОВЫЙ ВЕРДИКТ ДИАГНОСТИКИ" -ForegroundColor Magenta
Write-Host "======================================================================" -ForegroundColor Magenta
if ($issues.Count -eq 0) {
    Out-Log 'OK' "Все проверки пройдены! Zapret работает штатно (НОРМ)."
} else {
    Write-Host "Найдено проблем: $($issues.Count)`n" -ForegroundColor Red
    for ($i = 0; $i -lt $issues.Count; $i++) {
        Write-Host "$($i + 1). ПРИЧИНА: $($issues[$i])" -ForegroundColor Red
        Write-Host "   РЕШЕНИЕ: $($fixes[$i])`n" -ForegroundColor Green
        $rep.Add("ПРИЧИНА $($i + 1): $($issues[$i])")
        $rep.Add("РЕШЕНИЕ $($i + 1): $($fixes[$i])")
    }
}

$reportFile = Join-Path ([Environment]::GetFolderPath('Desktop')) "Enzli_Zapret_Diag.txt"
[System.IO.File]::WriteAllLines($reportFile, $rep, (New-Object System.Text.UTF8Encoding($false)))
($rep -join "`r`n") | Set-Clipboard
Write-Host "Отчёт сохранён на Рабочий стол ($reportFile) и СКОПИРОВАН в буфер обмена (Ctrl+V)." -ForegroundColor Cyan

# 7. Интерактивное меню автопочинки
while ($true) {
    Write-Host "`n--- Меню быстрого исправления ---" -ForegroundColor Yellow
    Write-Host "[1] Добавить папку Zapret в исключения Windows Defender"
    Write-Host "[2] Сбросить кэш DNS и перезапустить службу драйвера WinDivert"
    Write-Host "[3] Прогнать автоподбор пресетов (general*.bat) и найти рабочий"
    Write-Host "[0] Выход"
    $ch = Read-Host "Выберите действие (0-3)"

    if ($ch -eq '0' -or $ch -eq '') { break }
    elseif ($ch -eq '1') {
        Add-MpPreference -ExclusionPath $zapBase
        if ($zapRoot) { Add-MpPreference -ExclusionPath $zapRoot }
        Write-Host "[НОРМ] Папка $zapBase добавлена в исключения Windows Defender!" -ForegroundColor Green
    }
    elseif ($ch -eq '2') {
        ipconfig /flushdns | Out-Null
        sc.exe stop WinDivert 2>&1 | Out-Null
        Start-Sleep -Milliseconds 500
        sc.exe start WinDivert 2>&1 | Out-Null
        Write-Host "[НОРМ] Кэш DNS очищен, служба WinDivert перезапущена!" -ForegroundColor Green
    }
    elseif ($ch -eq '3') {
        if (-not $zapRoot -or $allBats.Count -eq 0) {
            Write-Host "[НЕ НОРМ] Пресеты не найдены в $zapBase" -ForegroundColor Red
            continue
        }
        # Умная приоритизация пресетов под провайдера (ASN) и статистику
        $prioList = switch -Regex ($ispName) {
            'Rostelecom|RTComm'      { @('general_alt.bat','general_alt2.bat','general.bat','general_fake_tls_auto.bat') }
            'MTS|Mobile TeleSystems' { @('general_alt3.bat','general_alt2.bat','general_alt.bat','general.bat') }
            'VimpelCom|Beeline'      { @('general.bat','general_alt.bat','general_alt2.bat','general_fake_tls_auto.bat') }
            'MegaFon'                { @('general_alt4.bat','general_alt3.bat','general_alt.bat','general.bat') }
            'ER-Telecom|Dom\.ru'     { @('general.bat','general_alt.bat','general_alt2.bat') }
            default                  { @('general.bat','general_alt.bat','general_alt2.bat','general_alt3.bat','general_fake_tls_auto.bat') }
        }
        $orderedBats = $allBats | Sort-Object {
            $idx = $prioList.IndexOf($_.Name)
            if ($idx -ge 0) { $idx } elseif ($_.Name -match 'mgts|kyivstar|alt\d+') { 100 } else { 50 }
        }, Name

        Write-Host "Умный перебор $($orderedBats.Count) пресетов (приоритет под вашего провайдера)..." -ForegroundColor Cyan
        $working = New-Object System.Collections.Generic.List[string]
        foreach ($b in $orderedBats) {
            Get-Process -Name "winws","winws2" | Stop-Process -Force
            Start-Sleep -Milliseconds 300
            $proc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$($b.FullName)`"" -WorkingDirectory $zapRoot -WindowStyle Hidden -PassThru
            Start-Sleep -Milliseconds 1200
            & curl.exe -sI --max-time 3 --doh-url $dohEndpoint "https://youtube.com" 2>$null | Out-Null
            $okYt = ($LASTEXITCODE -eq 0)
            & curl.exe -sI --max-time 3 --doh-url $dohEndpoint "https://discord.com" 2>$null | Out-Null
            $okDc = ($LASTEXITCODE -eq 0)
            if ($okYt -and $okDc) {
                Write-Host "  [НОРМ] $($b.Name) -> YouTube + Discord ПРОБИТЫ!" -ForegroundColor Green
                $working.Add($b.Name)
            } else {
                Write-Host "  [НЕ НОРМ] $($b.Name) -> YouTube=$okYt, Discord=$okDc" -ForegroundColor DarkGray
            }
            Get-Process -Name "winws","winws2" | Stop-Process -Force
            if ($proc -and -not $proc.HasExited) { Stop-Process -Id $proc.Id -Force }
        }
        if ($working.Count -gt 0) {
            Write-Host "`nРабочие пресеты для вашего провайдера: $($working -join ', ')" -ForegroundColor Green
            Write-Host "Выберите любой из них в Enzli Browser -> Расширения -> Zapret!" -ForegroundColor Cyan
        } else {
            Write-Host "`nНи один пресет не пробил соединение (проверьте, не включён ли VPN/v2rayN или антивирус)." -ForegroundColor Red
        }
    }
}