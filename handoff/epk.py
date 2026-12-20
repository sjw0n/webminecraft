import zlib,struct
def parse(raw):
    ents=[];o=0
    assert raw[:4]==b'HEAD'
    # HEAD: namelen(1) name, len(4) data, then marker
    l=raw[4];o=5+l  # after 'HEAD' + len + name  (name="file-type")
    n=int.from_bytes(raw[o:o+4],'big');o+=4
    head=raw[o:o+n];o+=n
    assert raw[o:o+1]==b'>',raw[o:o+4];o+=1
    while True:
        t=raw[o:o+4];o+=4
        if t!=b'FILE': print('end tag',t,raw[o:o+20]);break
        l=raw[o];o+=1;name=raw[o:o+l].decode();o+=l
        n=int.from_bytes(raw[o:o+4],'big');o+=4
        body=raw[o:o+n];o+=n
        crc=body[:4];data=body[4:-1];assert body[-1:]==b':'
        assert zlib.crc32(data)&0xffffffff==int.from_bytes(crc,'big'),name
        ents.append((name,data))
        assert raw[o:o+1]==b'>',(name,raw[o:o+4]);o+=1
    return head,ents,raw[o-4:]

def build(head,ents,tail):
    out=bytearray(b'HEAD'+bytes([9])+b'file-type'+len(head).to_bytes(4,'big')+head+b'>')
    for name,data in ents:
        nb=name.encode()
        out+=b'FILE'+bytes([len(nb)])+nb+(len(data)+5).to_bytes(4,'big')+(zlib.crc32(data)&0xffffffff).to_bytes(4,'big')+data+b':>'
    out+=tail
    return bytes(out)
