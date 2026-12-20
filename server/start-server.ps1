# 이 컴퓨터에서 마인크래프트 서버 + Cloudflare 터널을 켭니다 (PowerShell 에서 실행).
$S = 'E:\webcraft\mcserver'
$jv = (Get-ChildItem "$S\jdk" -Directory | Select-Object -First 1).FullName
if (-not (Get-Process java -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath "$jv\bin\java.exe" -ArgumentList '-Xms2G','-Xmx4G','-jar','paper.jar','--nogui' -WorkingDirectory $S -RedirectStandardOutput "$S\server.out" -RedirectStandardError "$S\server.err" -WindowStyle Hidden
}
if (-not (Get-Process cloudflared -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath "$S\cloudflared.exe" -ArgumentList '--config',"$S\cf\config.yml",'tunnel','run' -RedirectStandardError "$S\cf\tunnel.err" -RedirectStandardOutput "$S\cf\tunnel.out" -WindowStyle Hidden
}
Write-Host '서버 시작 요청 완료. 약 20초 뒤 wss://jdmc.corerepublix.co.kr/ 로 접속할 수 있어요.'
