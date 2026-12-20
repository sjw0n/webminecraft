"""모드 zip 만들기: scripts/mod/main.lua 에 문제 데이터(quiz-bank.js)와 보상표(rewards.json)를 Lua 로 변환해 붙임."""
import os as _os
ROOT = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
import re, json, io, zipfile

W = ROOT

def js_array_to_lua(js, name):
    m = re.search(r'var\s+' + name + r'\s*=\s*\[', js)
    assert m, name
    i = m.end() - 1
    depth = 0; j = i; instr = None; esc = False
    while True:
        c = js[j]
        if instr:
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == instr: instr = None
        else:
            if c in '"\'': instr = c
            elif c == '[': depth += 1
            elif c == ']':
                depth -= 1
                if depth == 0: break
        j += 1
    body = js[i:j + 1]
    # 문자열 밖의 [ ] -> { }, null -> nil
    out = []; instr = None; esc = False
    k = 0
    while k < len(body):
        c = body[k]
        if instr:
            out.append(c)
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == instr: instr = None
        else:
            if c in '"\'': instr = c; out.append(c)
            elif c == '[': out.append('{')
            elif c == ']': out.append('}')
            elif body.startswith('null', k): out.append('nil'); k += 3
            else: out.append(c)
        k += 1
    s = ''.join(out)
    # JS 주석 제거 (// ...)
    s = re.sub(r'^\s*//.*$', '', s, flags=re.M)
    return 'local %s = %s\n' % (name, s)

def build_main():
    js = open(W + r'\handoff\quiz-bank.js', encoding='utf-8').read()
    data = ''
    for n in ('VOCAB', 'CLOZE', 'SUB'):
        data += js_array_to_lua(js, n)
    rew = json.load(open(W + r'\scripts\rewards.json', encoding='utf-8-sig'))
    lua = 'local REWARDS = {\n' + ',\n'.join('  { %s, %d, %s }' % (json.dumps(r[0]), r[1], json.dumps(r[2], ensure_ascii=False)) for r in rew) + '\n}\n'
    src = open(W + r'\scripts\mod\main.lua', encoding='utf-8-sig').read()
    assert '--@@DATA@@' in src
    bank2 = open(W + r'\scripts\mod\bank2.lua', encoding='utf-8-sig').read()
    bank3 = open(W + r'\scripts\mod\bank3.lua', encoding='utf-8-sig').read()
    out = src.replace('--@@DATA@@', data + lua).replace('--@@BANK2@@', bank2).replace('--@@BANK3@@', bank3)
    import os
    if os.environ.get('SHIN_QUIZ_PERIOD'):
        out = out.replace('local PERIOD = 60 * 20', 'local PERIOD = %s * 20' % os.environ['SHIN_QUIZ_PERIOD'])
    if os.environ.get('SHIN_FPS_LOW'):
        out = out.replace('local FPS_LOW, FPS_HIGH = 24, 58', 'local FPS_LOW, FPS_HIGH = %s, 100000' % os.environ['SHIN_FPS_LOW'])
    if os.environ.get('SHIN_TESTKEYS'):
        out += """
keys.bind({ id = "tt_table", label = "TEST table+log", default = "g", onPress = function()
  commands.run("tp @s ~ ~ ~ 0 0")
  commands.run("setblock ~ ~1 ~2 minecraft:crafting_table")
  commands.run("give @s minecraft:oak_log 8")
  chat.print("table placed")
end })
keys.bind({ id = "tt_reward", label = "TEST reward", default = "j", onPress = function()
  local what = giveReward()
  chat.print("reward requested: " .. tostring(what))
end })
keys.bind({ id = "tt_creative", label = "TEST creative", default = "h", onPress = function()
  pcall(commands.run, "gamemode creative @s")
end })
"""
    if os.environ.get('SHIN_UNLOCK'):
        out = out.replace('local LOCK = true', 'local LOCK = false')
    return out

def build_zip():
    main = build_main()
    meta = {
        'api': 1, 'id': 'shin_quiz', 'main': 'main.lua', 'name': 'Shin English Quiz',
        'version': '1.1.0', 'permissions': ['commands'], 'authors': ['Shin Jaewon'],
        'description': '40초마다 영어 퀴즈, 제작/인벤토리 결과 퀴즈, 정답 보상, 크리에이티브 차단, 멀티플레이/LAN 호스트 서버 모드',
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('metadata.json', json.dumps(meta, ensure_ascii=False, indent=2))
        z.writestr('main.lua', main)
    return buf.getvalue(), main

if __name__ == '__main__':
    z, main = build_zip()
    open(W + r'\out\shin_quiz.zip', 'wb').write(z)
    open(W + r'\out\shin_quiz_main.lua', 'w', encoding='utf-8').write(main)
    print('zip', len(z), 'main', len(main))
