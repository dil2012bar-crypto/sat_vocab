@echo off
cd /d "d:\SAT Vocab"
powershell -NoProfile -Command "try { Invoke-RestMethod http://127.0.0.1:4000/api/admin/health -TimeoutSec 2 | Out-Null } catch { Start-ScheduledTask -TaskName 'SATVocabServer' -ErrorAction SilentlyContinue; Start-Sleep -Seconds 2 }"
start "" "http://localhost:4000"
