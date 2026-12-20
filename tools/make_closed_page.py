import base64, io
logo = base64.b64encode(open(r'E:\webcraft\work26\assets_extra\logo.webp', 'rb').read()).decode()
html = '''<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>서비스 종료</title>
<style>
  html,body{height:100%;margin:0;background:#fff}
  body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(14px,3vmin,28px);font-family:"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo","Segoe UI",system-ui,sans-serif;color:#111;-webkit-user-select:none;user-select:none}
  img{width:clamp(64px,14vmin,128px);height:auto}
  p{margin:0;padding:0 6vw;text-align:center;font-weight:600;font-size:clamp(17px,3.4vmin,30px);line-height:1.4}
  p.why{margin-top:-6px;font-weight:500;font-size:clamp(13px,2.4vmin,20px);color:#555}
</style>
</head>
<body>
<img alt="" src="data:image/webp;base64,@@LOGO@@">
<p>이제 더 이상 사용할 수 없습니다.</p>
<p class="why">사유: 쉬는 시간 무단 사용 및 선생님의 요청</p>
</body>
</html>
'''.replace('@@LOGO@@', logo)
io.open(r'E:\webcraft\work26\out\closed.html', 'w', encoding='utf-8', newline='\n').write(html)
print(len(html))


