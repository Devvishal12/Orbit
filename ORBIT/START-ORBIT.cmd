@echo off
setlocal
pushd "%~dp0" || exit /b 1

if not exist "serve.py" (
    echo Extract the complete ORBIT ZIP before running START-ORBIT.cmd.
    goto failed
)

py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if not errorlevel 1 goto launch_py
python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if not errorlevel 1 goto launch_python

echo Python 3.10 or later is required. Install it from https://www.python.org/downloads/
goto failed

:launch_py
py -3 serve.py --host 127.0.0.1 --port 0 --open
if errorlevel 1 goto failed
goto done

:launch_python
python serve.py --host 127.0.0.1 --port 0 --open
if errorlevel 1 goto failed
goto done

:failed
echo.
echo ORBIT could not start. Keep the message above for troubleshooting.
pause
popd
exit /b 1

:done
popd
exit /b 0
