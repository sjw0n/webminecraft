# JDMS MC SERVER 감시 프로그램: 서버(java)와 Cloudflare 터널이 꺼져 있으면 30초마다 다시 켭니다.
# 로그인할 때 작업 스케줄러가 이 파일을 실행합니다 (Claude 가 꺼져 있어도 계속 동작).
$S = 'E:\webcraft\mcserver'
$jv = (Get-ChildItem "$S\jdk" -Directory | Select-Object -First 1).FullName
while ($true) {
    if (-not (Get-Process java -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$S*" })) {
        Start-Process -FilePath "$jv\bin\java.exe" -ArgumentList '-Xms2G','-Xmx4G','-XX:+UseG1GC','-XX:MaxGCPauseMillis=40','-XX:+ParallelRefProcEnabled','-XX:+DisableExplicitGC','-jar','paper.jar','--nogui' -WorkingDirectory $S -RedirectStandardOutput "$S\server.out" -RedirectStandardError "$S\server.err" -WindowStyle Hidden
    }
    if (-not (Get-Process cloudflared -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$S*" })) {
        Start-Process -FilePath "$S\cloudflared.exe" -ArgumentList '--config',"$S\cf\config.yml",'tunnel','run' -WorkingDirectory $S -RedirectStandardError "$S\cf\tunnel.err" -RedirectStandardOutput "$S\cf\tunnel.out" -WindowStyle Hidden
    }
    if (-not (Get-CimInstance Win32_Process -Filter "Name='python.exe'" | Where-Object { $_.CommandLine -like '*status_proxy.py*' })) {
        Start-Process -FilePath 'C:\Users\신재원\AppData\Local\Programs\Python\Python312\python.exe' -ArgumentList 'E:\webcraft\mcserver\status_proxy.py' -WorkingDirectory $S -RedirectStandardError "$S\status.err" -RedirectStandardOutput "$S\status.out" -WindowStyle Hidden
    }
    Start-Sleep -Seconds 30
}

