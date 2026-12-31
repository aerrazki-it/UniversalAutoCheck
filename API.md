# Universal AutoCheck local API v1

Run npm start on the computer hosting the service. The scanner and native clients use the same JSON endpoints. Base URL is http://127.0.0.1:8777/api/v1 and the client contract is [openapi.json](openapi.json). Use application/json for POST. The service accepts loopback requests only. Browser clients must use the same origin. There is no network login or remote adapter control.

## Windows

A desktop client can use HttpClient against the base URL. To check the API in PowerShell, run

```powershell
$api = 'http://127.0.0.1:8777/api/v1'
Invoke-RestMethod -Uri "$api/capabilities"
$result = Invoke-RestMethod -Uri "$api/scans" -Method Post -ContentType 'application/json' -Body '{"vehicle":"tiguan","scenario":"egr-restricted","cycles":5}'
$result.summary.faults
```

## Android development

For an authorised USB debugging device connected to the host, run `adb reverse tcp:8777 tcp:8777`. The Android client can then use the same loopback URL. HTTP may need a debug-only localhost exception on Android. Keep production network security intact. Remove the forwarding with `adb reverse --remove tcp:8777`. See [Android documentation](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server). This runs Node and Python on the host, not on the tablet. An installed native app, standalone on-device runtime and Android USB driver are outside this backend.

## Operations

- GET /capabilities returns supported vehicle keys, scenario names, server defaults, protocols and availability. USB-only mode has simulation disabled.
- POST /scans starts an isolated virtual scan. Vehicle defaults to rav4 and scenario to the server startup option. Up to three simultaneous scans can run. A disconnect or 30 second deadline releases the worker. The response includes raw events, sweep samples, controller coverage, training findings and a fault summary. Do not interpret an empty list as proof of vehicle health. Check summary.checked and summary.issues. The summary covers standard fault services 03, 07 and 0A. Optional UDS records remain in events.
- POST /explain accepts {"code":"P0401"} or {"code":"010C"}. The returned lesson is a generic teaching example.
- POST /decode accepts a captured response from a native transport, for example {"protocol":"obd","data":"41 0C 1A F8"} or {"protocol":"elm","profile":"6","response":"7E8 04 41 0C 1A F8"}. The caller owns serial permissions and hardware. Decode performs no vehicle I/O.
- Input limit is 256 KiB. Invalid inputs return 400, foreign origins 403, disabled simulation 409, excessive payloads 413, wrong content type 415 and busy workers 503. Error bodies have an error string. Never log raw VIN-bearing responses in shared logs.
