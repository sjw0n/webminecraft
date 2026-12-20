import os as _os
ROOT = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
import sys
sys.path.insert(0, (ROOT + r'\pylibs')); sys.path.insert(0, (ROOT + r'\tools'))
from lupa import LuaRuntime
import mkmod
z, m = mkmod.build_zip()
lua = LuaRuntime(unpack_returned_tuples=True)
r = lua.eval("function(s) local f,e=load(s) if f then return \"OK\" else return e end end")(m)
print(r)
b3 = open((ROOT + r'\scripts\mod\bank3.lua'), encoding='utf-8-sig').read()
chk = """
local bad = {}
for i, c in ipairs(CLOZE) do if type(c[1])~='string' or not c[1]:find('_____',1,true) or c[2]==nil or c[2]=='' or #c[3]~=3 then bad[#bad+1]='CLOZE'..i end end
for i, c in ipairs(ADV) do if type(c[1])~='string' or c[2]==nil or c[2]=='' or #c[3]~=3 then bad[#bad+1]='ADV'..i end end
for i, c in ipairs(SUB2) do if #c[3]<1 then bad[#bad+1]='SUB'..i end end
return #VOCAB, #CLOZE, #ADV, #SUB2, table.concat(bad, ',')
"""
code = "VOCAB={} CLOZE={} ADV={} SUB2={}\n" + b3 + "\n" + chk
print(lua.execute(code))

